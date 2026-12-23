"""One small Cross-Encoder experiment using the same pairs as the SBERT runs."""
import argparse
import csv
import hashlib
import json
import platform
from collections import Counter
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path
from time import perf_counter

import torch
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
from torch.nn import functional as F
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from train_resume_matcher import LABELS, read_splits, save_checkpoint, save_json

LIMIT = 512
CLASSES = list(LABELS.values())


def encode(tokenizer, rows):
    # The job plays the role of a query. Truncate the longer side first.
    cv, jd, labels = zip(*rows)
    unique = list(dict.fromkeys(jd + cv))
    lengths = tokenizer(unique, add_special_tokens=False, truncation=False,
                        return_length=True, verbose=False)['length']
    lengths = dict(zip(unique, lengths))
    specials = tokenizer.num_special_tokens_to_add(pair=True)
    truncated = sum(lengths[c] + lengths[j] + specials > LIMIT for c, j in zip(cv, jd))
    features = tokenizer(list(jd), list(cv), padding='max_length', truncation='longest_first',
                         max_length=LIMIT, return_tensors='pt')
    return dict(features), torch.tensor(labels), truncated


def run_pass(model, data, args, optimizer=None, weights=None):
    training = optimizer is not None
    model.train(training)
    features, labels, _ = data
    order = torch.randperm(len(labels)) if training else torch.arange(len(labels))
    logits = []
    with torch.set_grad_enabled(training):
        for ids in order.split(args.batch_size):
            x = {k: v[ids].to(args.device) for k, v in features.items()}
            if training:
                optimizer.zero_grad(set_to_none=True)
            with torch.autocast('cuda', dtype=torch.bfloat16, enabled=args.bf16):
                scores = model(**x).logits
            if training:
                loss = F.cross_entropy(scores.float(), labels[ids].to(args.device), weight=weights)
                if not torch.isfinite(loss):
                    raise ValueError('Non-finite loss')
                loss.backward()
                optimizer.step()
            else:
                logits.append(scores.float().cpu())
    if training:
        return
    scores = torch.cat(logits)
    if not torch.isfinite(scores).all():
        raise ValueError('Non-finite prediction')
    pred = scores.argmax(1).tolist()
    truth = labels.tolist()
    precision, recall, f1, _ = precision_recall_fscore_support(
        truth, pred, labels=CLASSES, average='macro', zero_division=0)
    return {'loss': F.cross_entropy(scores, labels).item(), 'precision_macro': float(precision),
            'recall_macro': float(recall), 'f1_macro': float(f1),
            'confusion_matrix': confusion_matrix(truth, pred, labels=CLASSES).tolist()}


def validate_splits(splits, hashes, seed, reference):
    config = reference['provenance']
    if (config['dataset_sha256'] != hashes or config['seed'] != seed or config['synthetic_smoke']):
        raise ValueError('The reference must use the same CSVs and seed')
    for part, rows in splits.items():
        counts = Counter(str(r[2]) for r in rows)
        if counts != config['split_label_counts'][part] or len(counts) != 3:
            raise ValueError(f'Mismatched label counts for {part}')
    for col in [0, 1]:
        seen = set()
        for rows in splits.values():
            values = {r[col] for r in rows}
            if seen.intersection(values):
                raise ValueError('Same CV or job text in different splits')
            seen.update(values)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ['base', 'data', 'reference', 'run-dir']:
        parser.add_argument('--' + name, type=Path, required=True)
    parser.add_argument('--device', choices=['cpu', 'cuda'], default='cpu')
    parser.add_argument('--bf16', action='store_true')
    parser.add_argument('--epochs', type=int, default=10)
    parser.add_argument('--batch-size', type=int, default=8)
    parser.add_argument('--patience', type=int, default=2)
    parser.add_argument('--seed', type=int, default=42)
    args = parser.parse_args()
    out = args.run_dir
    if out.exists() or min(args.epochs, args.batch_size, args.patience) < 1:
        parser.error('Select a new run directory and positive parameters')
    if args.device == 'cuda' and not torch.cuda.is_available():
        parser.error('CUDA unavailable')
    if args.bf16 and (args.device != 'cuda' or not torch.cuda.is_bf16_supported()):
        parser.error('BF16 requires compatible CUDA hardware')
    torch.set_num_threads(2)
    torch.manual_seed(args.seed)
    start = perf_counter()
    hashes = {f: hashlib.sha256((args.data / f).read_bytes()).hexdigest() for f in ('train.csv', 'test.csv')}
    reference = json.loads((args.reference / 'evaluation.json').read_text(encoding='utf-8'))
    splits, discarded = read_splits(args.data, args.seed)
    validate_splits(splits, hashes, args.seed, reference)
    source = json.loads((args.base / 'provenance.json').read_text(encoding='utf-8'))
    if hashlib.sha256((args.base / 'model.safetensors').read_bytes()).hexdigest() != source['sha256']['model.safetensors']:
        raise ValueError('Base model checksum mismatch')
    out.mkdir(parents=True)
    def log(event, **values):
        line = json.dumps({'time_utc': datetime.now(timezone.utc).isoformat(), 'event': event, **values},
                          allow_nan=False)
        with (out / 'events.jsonl').open('a', encoding='utf-8') as handle:
            print(line, file=handle)
        print(line, flush=True)

    counts = Counter(r[2] for r in splits['train'])
    weights = [len(splits['train']) / (3 * counts[i]) for i in CLASSES]
    config = dict(model=source, dataset_sha256=hashes, seed=args.seed,
                  split_label_counts=reference['provenance']['split_label_counts'], discarded=discarded,
                  device=args.device, gpu=torch.cuda.get_device_name() if args.device == 'cuda' else None,
                  versions={k: version(k) for k in ('torch', 'transformers', 'scikit-learn')},
                  python=platform.python_version(), bf16=args.bf16, labels=LABELS,
                  batch_size=args.batch_size, max_epochs=args.epochs, patience=args.patience,
                  optimizer='AdamW', learning_rate=2e-5, input='JD first, CV second', max_tokens=LIMIT,
                  truncation='longest_first', training_loss='weighted cross entropy', class_weights=weights,
                  reporting_loss='unweighted cross entropy', prediction='argmax of three logits',
                  selection='highest validation macro F1, earliest tie', test_used_for_selection=False)
    save_json(out / 'run_config.json', config)
    log('start', seed=args.seed, gpu=config['gpu'], counts={k: len(v) for k, v in splits.items()})
    tokenizer = AutoTokenizer.from_pretrained(args.base, local_files_only=True)
    model = AutoModelForSequenceClassification.from_pretrained(args.base, local_files_only=True)
    # Retain the pretrained six-layer encoder, replacing the single ranking score.
    model.classifier = torch.nn.Linear(model.classifier.in_features, 3)
    model.num_labels = 3
    model.config.num_labels = 3
    model.config.id2label = {v: k for k, v in LABELS.items()}
    model.config.label2id = LABELS.copy()
    model.to(args.device)
    opt = torch.optim.AdamW(model.parameters(), lr=config['learning_rate'])
    weights = torch.tensor(weights, device=args.device)
    train = encode(tokenizer, splits['train'])
    val = encode(tokenizer, splits['validation'])
    truncated = {'train': train[2], 'validation': val[2]}
    log('prepared', truncated=truncated, parameters=sum(p.numel() for p in model.parameters()))
    best, history = None, []
    checkpoint = out / 'best_model'
    for epoch in range(1, args.epochs + 1):
        tick = perf_counter()
        run_pass(model, train, args, opt, weights)
        row = {'epoch': epoch}
        for part, data in [('train', train), ('validation', val)]:
            scores = run_pass(model, data, args)
            row.update({part + '_' + k: v for k, v in scores.items() if k != 'confusion_matrix'})
        row['improved'] = best is None or row['validation_f1_macro'] > best['validation_f1_macro']
        if row['improved']:
            best = row
            save_checkpoint(model, checkpoint, dict(config, best_epoch=epoch,
                            validation_f1_macro=row['validation_f1_macro']))
            tokenizer.save_pretrained(checkpoint)
        row['epochs_without_improvement'] = epoch - best['epoch']
        row['seconds'] = perf_counter() - tick
        history.append(row)
        log('epoch', **row)
        save_json(out / 'training_history.json', history)
        with (out / 'training_history.csv').open('w', encoding='utf-8-sig', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=list(row))
            writer.writeheader()
            writer.writerows(history)
        if row['epochs_without_improvement'] >= args.patience:
            break
    training_seconds = perf_counter() - start
    stopped = row['epochs_without_improvement'] >= args.patience
    log('selection', best_epoch=best['epoch'], stopped_early=stopped, seconds=training_seconds)
    del model, opt
    selected = AutoModelForSequenceClassification.from_pretrained(checkpoint, local_files_only=True).to(args.device)
    verified = run_pass(selected, val, args)
    if abs(verified['f1_macro'] - best['validation_f1_macro']) > 1e-8:
        raise ValueError('Restored checkpoint does not reproduce validation F1')
    tick = perf_counter()
    test = encode(tokenizer, splits['test'])
    truncated['test'] = test[2]
    metrics = run_pass(selected, test, args)
    report = dict(provenance=config, best_epoch=best['epoch'], epochs=len(history),
                  early_stopped=stopped, training_seconds=training_seconds, truncated=truncated,
                  validation=verified, test=metrics, test_seconds=perf_counter()-tick)
    save_json(out / 'evaluation.json', report)
    log('test', **metrics, truncated=test[2], seconds=report['test_seconds'])


if __name__ == '__main__':
    main()
