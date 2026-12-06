"""Train a local Sentence-BERT candidate and compare it with the base encoder."""
import argparse
import csv
import hashlib
import json
import random
import re
import shutil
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


def predict(scores, thresholds):
    lo, hi = thresholds
    return [int(score >= lo) + int(score >= hi) for score in scores]


def evaluate(model, splits):
    from sklearn.metrics import precision_recall_fscore_support
    start = perf_counter()
    validation = [model.explain(cv, jd)['cosine_similarity'] for cv, jd, _ in splits['validation']]
    thresholds = calibrate(validation, [label for _, _, label in splits['validation']])
    start_test = perf_counter()
    scores = [model.explain(cv, jd)['cosine_similarity'] for cv, jd, _ in splits['test']]
    test_seconds = perf_counter() - start_test
    precision, recall, f1, _ = precision_recall_fscore_support(
        [label for _, _, label in splits['test']], predict(scores, thresholds),
        labels=list(LABELS.values()), average='macro', zero_division=0)
    return {'precision_macro': precision, 'recall_macro': recall, 'f1_macro': f1,
            'thresholds': thresholds, 'test_seconds': test_seconds,
            'total_evaluation_seconds': perf_counter() - start}


def fit(model, rows, epochs, seed):
    import torch
    from core.sbert_baseline import chunk_text

    model.train()
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-5)
    tokenizer = model.tokenizer
    rng = random.Random(seed)
    rows = list(rows)
    for _ in range(epochs):
        rng.shuffle(rows)
        for cv, jd, label in rows:
            groups = [chunk_text(text, tokenizer, model.max_seq_length) for text in (cv, jd)]
            chunks = groups[0] + groups[1]
            features = tokenizer([chunk['text'] for chunk in chunks], padding=True, return_tensors='pt')
            vectors = torch.nn.functional.normalize(model(dict(features))['sentence_embedding'])
            weights = vectors.new_tensor([
                max(1, chunk['token_count'] - tokenizer.num_special_tokens_to_add(pair=False))
                for chunk in chunks])
            split = len(groups[0])
            pooled = [(group * weight[:, None]).sum(dim=0)
                      for group, weight in zip(vectors.split([split, len(groups[1])]),
                                               weights.split([split, len(groups[1])]))]
            score = torch.nn.functional.cosine_similarity(*pooled, dim=0)
            loss = (score - label / 2) ** 2
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--data', type=Path, help='Directory of CSVs authorized for training')
    source.add_argument('--evidence-pilot', action='store_true',
                        help='Use the synthetic CV evidence pilot, never a production benchmark')
    parser.add_argument('--epochs', type=int, default=1)
    parser.add_argument('--seed', type=int, default=42)
    args = parser.parse_args()
    if args.epochs < 1 or args.output.exists():
        parser.error('Use a positive epoch count and a new output directory')

    import torch
    from core.sbert_baseline import SbertBaseline
    from core.text_features import VERSION

    torch.set_num_threads(2)
    torch.manual_seed(args.seed)
    pilot_path = ROOT / 'data/cv_evidence_pilot_v1.json'
    if args.evidence_pilot:
        splits = json.loads(pilot_path.read_text(encoding='utf-8'))
        discarded = {}
    elif args.data:
        splits, discarded = read_splits(args.data, args.seed)
    else:
        splits, discarded = smoke_splits(), {}
    counts = {part: dict(Counter(label for _, _, label in rows)) for part, rows in splits.items()}
    if any(len(count) != len(LABELS) for count in counts.values()):
        parser.error(f'Every split must contain all three labels. Counts: {counts}')
    baseline = SbertBaseline(args.base)
    metrics = {'baseline': evaluate(baseline, splits)}
    start = perf_counter()
    fit(baseline.model, splits['train'], args.epochs, args.seed)
    training_seconds = perf_counter() - start
    provenance = {**baseline.provenance, 'experiment': 'resume-fit-v1',
                  'synthetic_smoke': args.data is None, 'seed': args.seed, 'epochs': args.epochs,
                  'learning_rate': 2e-5, 'target_cosines': [0, 0.5, 1],
                  'preprocessing': VERSION, 'split_label_counts': counts, 'discarded_pairs': discarded}
    if args.data:
        provenance['dataset_sha256'] = {
            name: hashlib.sha256((args.data / name).read_bytes()).hexdigest()
            for name in ('train.csv', 'test.csv')}
    if args.evidence_pilot:
        provenance['dataset_sha256'] = {pilot_path.name: hashlib.sha256(pilot_path.read_bytes()).hexdigest()}
        provenance['experiment'] = 'cv-evidence-pilot-v1'
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.output.parent) as temporary:
        candidate = Path(temporary) / 'candidate'
        baseline.model.save_pretrained(str(candidate), create_model_card=False)
        (candidate / 'provenance.json').write_text(json.dumps(provenance, indent=2), encoding='utf-8')
        metrics['candidate'] = evaluate(SbertBaseline(candidate), splits)
        report = {'provenance': provenance, 'training_seconds': training_seconds, **metrics}
        (candidate / 'evaluation.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        shutil.copytree(candidate, args.output)
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
