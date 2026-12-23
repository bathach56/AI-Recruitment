"""Train a local Sentence-BERT candidate and compare it with the base encoder."""
import argparse
import csv
import hashlib
import json
import math
import random
import re
import sys
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'ai-service'))
from core.text_features import preprocess

LABELS = {'No Fit': 0, 'Potential Fit': 1, 'Good Fit': 2}
PHONE = re.compile(r'(?<!\w)(?:\+?\d[(). \t-]*){7,15}(?!\w)')


def clean(text):
    return preprocess(PHONE.sub(' ', text))['semantic_text']


def bucket(text, seed):
    value = hashlib.sha256(f'{seed}\0{text}'.encode()).digest()[0]
    return 'train' if value < 180 else 'validation' if value < 218 else 'test'


def read_splits(directory, seed):
    csv.field_size_limit(1_000_000)
    pairs = {}
    for name in ('train.csv', 'test.csv'):
        with (directory / name).open(encoding='utf-8-sig', newline='') as handle:
            for row in csv.DictReader(handle):
                cv, jd = map(clean, (row['resume_text'], row['job_description_text']))
                if cv and jd:
                    pairs.setdefault((cv, jd), set()).add(LABELS[row['label']])
    splits = {name: [] for name in ('train', 'validation', 'test')}
    discarded = Counter()
    for (cv, jd), labels in pairs.items():
        cv_split, jd_split = bucket(cv, seed), bucket(jd, seed)
        if len(labels) != 1:
            discarded['conflicting_labels'] += 1
        elif cv_split != jd_split:
            discarded['cross_split'] += 1
        else:
            splits[cv_split].append((cv, jd, next(iter(labels))))
    return splits, dict(discarded)


def smoke_splits():
    return {
        'train': [('Built C# web APIs.', 'Develop ASP.NET APIs.', 2),
                  ('Used Python in class.', 'Junior Python developer.', 1),
                  ('Managed payroll.', 'Operate Kubernetes clusters.', 0)],
        'validation': [('Designed invoices.', 'Automate billing.', 1),
                       ('Built React pages.', 'Implement React interfaces.', 2),
                       ('Prepared meals.', 'Maintain Linux servers.', 0)],
        'test': [('Optimized SQL queries.', 'Improve database query performance.', 2),
                 ('Used Excel reports.', 'Analyst with Excel and SQL.', 1),
                 ('Edited videos.', 'Repair industrial machinery.', 0)],
    }


def calibrate(scores, labels):
    from sklearn.metrics import f1_score
    thresholds = sorted({-1.01, 1.01, *scores})
    # Bound the validation grid for larger datasets.
    step = max(1, len(thresholds) // 20)
    grid = sorted(set(thresholds[::step] + [thresholds[-1]]))
    return max(((lo, hi) for lo in grid for hi in grid if lo <= hi),
               key=lambda t: f1_score(labels, predict(scores, t),
                                      labels=list(LABELS.values()), average='macro', zero_division=0))


def calibrate_exact(scores, labels):
    """All distinct three-way cuts on validation, keeping tied scores together."""
    import numpy as np
    if len(scores) != len(labels) or not len(scores) or not np.isfinite(scores).all():
        raise ValueError('Expected one finite score per label')
    order = np.argsort(scores)
    sorted_scores = np.asarray(scores)[order]
    grid = np.unique(np.r_[-1.01, sorted_scores, 1.01])
    cuts = np.searchsorted(sorted_scores, grid)
    cumulative = np.vstack((np.zeros(3), np.eye(3)[np.asarray(labels)[order]].cumsum(axis=0)))
    counts = cumulative[-1]
    prefix = cumulative[cuts]
    # F1 for a class equals 2 * TP / (actual count + predicted count).
    first = 2 * prefix[:, 0] / np.maximum(1, counts[0] + cuts)
    last = 2 * (counts[2] - prefix[:, 2]) / np.maximum(1, counts[2] + len(scores) - cuts)
    best = -1
    for i, low in enumerate(grid):
        middle = 2 * (prefix[i:, 1] - prefix[i, 1]) / np.maximum(1, counts[1] + cuts[i:] - cuts[i])
        totals = first[i] + middle + last[i:]
        j = int(totals.argmax())
        if totals[j] > best:
            best = totals[j]
            selected = (float(low), float(grid[i+j]))
    return selected


def training_weights(rows, previous_scores=None):
    """Mean-one train weights. Mine only labeled negatives from the previous epoch."""
    counts = Counter(row[2] for row in rows)
    weights = [1 / math.sqrt(counts[row[2]]) for row in rows]
    if previous_scores is not None:
        if len(previous_scores) != len(rows):
            raise ValueError('Missing training predictions')
        negatives = [i for i, row in enumerate(rows) if row[2] == 0]
        negatives.sort(key=lambda i: previous_scores[i], reverse=True)
        for i in negatives[:len(negatives) // 5]:
            weights[i] *= 1.5
    scale = len(weights) / sum(weights)
    return [w * scale for w in weights]


def predict(scores, thresholds):
    lo, hi = thresholds
    return [int(score >= lo) + int(score >= hi) for score in scores]


def score_metrics(scores, rows, thresholds=None):
    """Calibrate on validation only. MSE uses the same targets as the optimizer."""
    from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
    labels = [row[2] for row in rows]
    if not scores or len(scores) != len(labels) or not all(map(math.isfinite, scores)):
        raise ValueError('Missing or non-finite predictions')
    if thresholds is None:
        thresholds = calibrate(scores, labels)
    predicted = predict(scores, thresholds)
    classes = list(LABELS.values())
    precision, recall, f1, _ = precision_recall_fscore_support(
        labels, predicted, labels=classes, average='macro', zero_division=0)
    loss = sum((s - label / 2) ** 2 for s, label in zip(scores, labels)) / len(labels)
    return {'loss': loss, 'precision_macro': float(precision), 'recall_macro': float(recall),
            'f1_macro': float(f1), 'thresholds': thresholds,
            'confusion_matrix': confusion_matrix(labels, predicted, labels=classes).tolist()}


def prepare_documents(model, rows):
    """Tokenize each unique document once, with the same chunk boundaries as the API."""
    from core.sbert_baseline import chunk_text
    tokenizer = model.tokenizer
    docs = {}
    for cv, jd, _ in rows:
        for text in (cv, jd):
            if text not in docs:
                chunks = chunk_text(preprocess(text)['semantic_text'], tokenizer, model.max_seq_length)
                docs[text] = tokenizer([c['text'] for c in chunks], padding='max_length',
                                       max_length=model.max_seq_length, return_tensors='pt')
                if len(docs) % 100 == 0:
                    print(f'  {len(docs)} unique documents prepared', flush=True)
    return docs


def embed(model, docs, texts, device, amp=False):
    """Pool normalized chunk embeddings by non-special token count, as in SbertBaseline."""
    import torch
    from torch.nn import functional as F
    blocks = [docs[text] for text in texts]
    features = {k: torch.cat([b[k] for b in blocks]).to(device) for k in blocks[0]}
    counts = [len(b['input_ids']) for b in blocks]
    weights = (features['attention_mask'].sum(1) - model.tokenizer.num_special_tokens_to_add(False)).clamp_min(1)
    with torch.autocast('cuda', dtype=torch.bfloat16, enabled=amp):
        vectors = model(features)['sentence_embedding']
    weighted = F.normalize(vectors.float()) * weights[:, None]
    return F.normalize(torch.stack([part.sum(0) for part in weighted.split(counts)]))


def score_pairs(model, docs, rows, device):
    import torch
    model.eval()
    texts = list(dict.fromkeys(text for cv, jd, _ in rows for text in (cv, jd)))
    embeddings = {}
    with torch.inference_mode():
        for start in range(0, len(texts), 8):
            block = texts[start:start + 8]
            embeddings.update(zip(block, embed(model, docs, block, device).cpu()))
        return [float(torch.dot(embeddings[cv], embeddings[jd]).clamp(-1, 1)) for cv, jd, _ in rows]


def split_batch(rows, docs, limit=112):
    part, used = [], 0
    for row in rows:
        chunks = sum(len(docs[t]['input_ids']) for t in row[:2])
        if part and used + chunks > limit:
            yield part
            part, used = [], 0
        part.append(row)
        used += chunks
    if part:
        yield part


def train_epoch(model, docs, rows, optimizer, rng, batch_size, device, amp, weights=None):
    import torch
    model.train()
    order = [(cv, jd, label, weights[i] if weights is not None else 1.0)
             for i, (cv, jd, label) in enumerate(rows)]
    rng.shuffle(order)
    total = 0.0
    for start in range(0, len(order), batch_size):
        batch = order[start:start + batch_size]
        optimizer.zero_grad(set_to_none=True)
        # Long CVs can fill GPU memory. Accumulate gradients without changing
        # the effective batch size or giving a shorter sub-batch extra weight.
        for part in split_batch(batch, docs):
            texts = [text for cv, jd, _, _ in part for text in (cv, jd)]
            vectors = embed(model, docs, texts, device, amp)
            scores = (vectors[::2] * vectors[1::2]).sum(1)
            targets = scores.new_tensor([row[2] / 2 for row in part])
            factors = scores.new_tensor([row[3] for row in part])
            loss = ((scores - targets).square() * factors).sum() / len(batch)
            if not torch.isfinite(loss):
                raise ValueError('Non-finite training loss')
            loss.backward()
            total += loss.item() * len(batch)
        optimizer.step()
        if (start // batch_size + 1) % 100 == 0:
            print(f'  {start + len(batch)}/{len(rows)} pairs', flush=True)
    return total / len(rows)


def save_json(path, value):
    temp = path.with_suffix('.json.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    temp.replace(path)


def save_checkpoint(model, path, provenance):
    # Only replace a checkpoint inside this new run, after the new weights are complete.
    with TemporaryDirectory(dir=path.parent) as staging:
        new = Path(staging) / 'new'
        old = Path(staging) / 'previous'
        model.save_pretrained(str(new), create_model_card=False)
        save_json(new / 'provenance.json', provenance)
        if path.exists():
            path.rename(old)
        try:
            new.rename(path)
        except OSError:
            if old.exists():
                old.rename(path)
            raise


def fit(model, splits, args, output, checkpoint, provenance):
    import torch
    print('Preparing train and validation documents...', flush=True)
    train, validation = splits['train'], splits['validation']
    docs = prepare_documents(model, train + validation)
    improved = getattr(args, 'improved', False)
    train_scores = None
    optimizer = torch.optim.AdamW(model.parameters(), lr=provenance.get('learning_rate', 2e-5))
    rng = random.Random(args.seed)
    history = []
    best = None
    for epoch in range(1, args.epochs + 1):
        print(f'Epoch {epoch}/{args.epochs}', flush=True)
        start = perf_counter()
        weights = training_weights(train, train_scores) if improved else None
        step_loss = train_epoch(model, docs, train, optimizer, rng, args.batch_size, args.device, args.bf16, weights)
        # Compare both splits at the same model state, with dropout disabled.
        val_scores = score_pairs(model, docs, validation, args.device)
        cuts = calibrate_exact(val_scores, [r[2] for r in validation]) if improved else None
        val = score_metrics(val_scores, validation, cuts)
        train_scores = score_pairs(model, docs, train, args.device)
        tr = score_metrics(train_scores, train, val['thresholds'])
        row = {'epoch': epoch, 'optimization_loss': step_loss}
        for prefix, metrics in [('train', tr), ('validation', val)]:
            for key in ('loss', 'precision_macro', 'recall_macro', 'f1_macro'):
                row[f'{prefix}_{key}'] = metrics[key]
        row['threshold_low'], row['threshold_high'] = val['thresholds']
        row['improved'] = best is None or val['f1_macro'] > best['validation_f1_macro']
        if row['improved']:
            best = row
            save_checkpoint(model, checkpoint, {**provenance, 'epochs': epoch,
                            'validation_f1_macro': val['f1_macro'], 'thresholds': val['thresholds']})
        row['epochs_without_improvement'] = epoch - best['epoch']
        row['seconds'] = perf_counter() - start
        history.append(row)
        save_json(output / 'training_history.json', history)
        with (output / 'training_history.csv').open('w', encoding='utf-8-sig', newline='') as handle:
            writer = csv.DictWriter(handle, fieldnames=list(row))
            writer.writeheader()
            writer.writerows(history)
        print(json.dumps(row), flush=True)
        from training_plots import plot_curves
        plot_curves(output, history, provenance, best['epoch'])
        if row['epochs_without_improvement'] >= args.patience:
            print(f"Early stopping. Best epoch: {best['epoch']}", flush=True)
            break
    return history, best


def evaluate(model, splits, device, thresholds=None):
    start = perf_counter()
    if thresholds is None:
        val = splits['validation']
        scores = score_pairs(model, prepare_documents(model, val), val, device)
        thresholds = calibrate(scores, [row[2] for row in val])
    start_test = perf_counter()
    test = splits['test']
    scores = score_pairs(model, prepare_documents(model, test), test, device)
    result = score_metrics(scores, test, thresholds)
    result.update(test_seconds=perf_counter() - start_test, total_evaluation_seconds=perf_counter() - start)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', type=Path, required=True)
    dest = parser.add_mutually_exclusive_group(required=True)
    dest.add_argument('--output', type=Path, help='Legacy layout: the output itself is the best model')
    dest.add_argument('--run-dir', type=Path, help='New run folder with reports and best_model/')
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--data', type=Path, help='Directory with train.csv and test.csv')
    source.add_argument('--evidence-pilot', action='store_true', help='Synthetic CV evidence pilot')
    parser.add_argument('--epochs', type=int, default=10)
    parser.add_argument('--patience', type=int, default=2)
    parser.add_argument('--batch-size', type=int, default=1)
    parser.add_argument('--device', choices=['cpu', 'cuda'], default='cpu')
    parser.add_argument('--bf16', action='store_true', help='Use CUDA bfloat16 for the training forward pass')
    parser.add_argument('--seed', type=int, default=42)
    parser.add_argument('--improved', action='store_true',
                        help='Lower LR, class weighting, hard negatives and exact validation thresholds')
    args = parser.parse_args()
    output = args.run_dir or args.output
    if min(args.epochs, args.patience, args.batch_size) < 1 or output.exists():
        parser.error('Use positive epochs, patience and batch size, and a new output directory')

    import torch
    from importlib.metadata import version
    from core.sbert_baseline import SbertBaseline
    from core.text_features import VERSION
    if args.device == 'cuda' and not torch.cuda.is_available():
        parser.error('CUDA is unavailable in this PyTorch environment')
    if args.bf16 and (args.device != 'cuda' or not torch.cuda.is_bf16_supported()):
        parser.error('BF16 requires a compatible CUDA device')
    torch.set_num_threads(2)
    torch.manual_seed(args.seed)
    pilot_path = ROOT / 'data/cv_evidence_pilot_v1.json'
    files = []
    if args.evidence_pilot:
        splits = json.loads(pilot_path.read_text(encoding='utf-8'))
        discarded = {}
        files = [pilot_path]
    elif args.data:
        splits, discarded = read_splits(args.data, args.seed)
        files = [args.data / name for name in ('train.csv', 'test.csv')]
    else:
        splits, discarded = smoke_splits(), {}
    counts = {part: dict(Counter(label for _, _, label in rows)) for part, rows in splits.items()}
    if any(set(count) != set(LABELS.values()) for count in counts.values()):
        parser.error(f'Every split must contain all three labels. Counts: {counts}')
    print('Split label counts:', counts, flush=True)
    base = SbertBaseline(args.base)
    provenance = {**base.provenance, 'experiment': 'cv-evidence-pilot-v1' if args.evidence_pilot else 'resume-fit-v1',
                  'synthetic_smoke': args.data is None, 'seed': args.seed, 'max_epochs': args.epochs,
                  'patience': args.patience, 'batch_size': args.batch_size, 'device': args.device,
                  'gpu': torch.cuda.get_device_name() if args.device == 'cuda' else None,
                  'bf16': args.bf16, 'learning_rate': 2e-5, 'optimizer': 'AdamW', 'target_cosines': [0, 0.5, 1],
                  'selection': 'highest validation macro F1, first epoch wins ties',
                  'preprocessing': VERSION, 'split_label_counts': counts, 'discarded_pairs': discarded,
                  'dataset_sha256': {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in files},
                  'versions': {k: version(k) for k in ('torch', 'sentence-transformers', 'scikit-learn')}}
    if args.improved:
        provenance.update(experiment='resume-fit-v2', learning_rate=1e-5,
                          class_weight='inverse square root of training frequency, mean normalized',
                          hard_negative='from epoch 2, top 20% of train No Fit by prior cosine x 1.5',
                          calibration='candidate: all validation cuts; baseline: original grid')
    print(f'Using {args.device}, batch size {args.batch_size}, max epochs {args.epochs}', flush=True)
    output.mkdir(parents=True)
    save_json(output / 'run_config.json', provenance)
    checkpoint = output / 'best_model'
    start = perf_counter()
    history, best = fit(base.model.to(args.device), splits, args, output, checkpoint, provenance)
    training_seconds = perf_counter() - start
    del base
    # Freeze the winning epoch and both cutoffs before looking at any test scores.
    results = {}
    for name, path in [('baseline', args.base), ('candidate', checkpoint)]:
        print(f'Evaluating {name} on held-out test pairs...', flush=True)
        loaded = SbertBaseline(path)
        thresholds = loaded.provenance['thresholds'] if name == 'candidate' else None
        results[name] = evaluate(loaded.model.to(args.device), splits, args.device, thresholds)
        del loaded
    report = {'provenance': {**provenance, 'epochs': len(history)}, 'best_epoch': best['epoch'],
              'best_validation_f1_macro': best['validation_f1_macro'],
              'early_stopped': history[-1]['epochs_without_improvement'] >= args.patience,
              'training_seconds': training_seconds, 'test_used_for_selection': False, **results}
    save_json(output / 'evaluation.json', report)
    if args.output:
        for item in list(checkpoint.iterdir()):
            item.rename(output / item.name)
        checkpoint.rmdir()
    print(json.dumps(report, indent=2), flush=True)
    from training_plots import plot_run
    plot_run(output)


if __name__ == '__main__':
    main()
