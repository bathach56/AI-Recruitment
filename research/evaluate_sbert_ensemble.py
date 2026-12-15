"""Compare two pretrained SBERT encoders and their equal-weight score average."""
import argparse
import csv
import hashlib
import json
import random
from collections import Counter
from pathlib import Path
from time import perf_counter

import numpy as np
import torch
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score

from train_resume_matcher import LABELS, calibrate, clean, predict
from core.sbert_baseline import SbertBaseline
from core.text_features import VERSION


def sample_pairs(source, seed):
    csv.field_size_limit(1_000_000)
    with source.open(encoding='utf-8-sig', newline='') as handle:
        rows = [(clean(row['resume_text']), clean(row['job_description_text']),
                 LABELS[row['label']]) for row in csv.DictReader(handle)]
    rng = random.Random(seed)
    validation_jobs = set(rng.sample(sorted({jd for cv, jd, _ in rows if cv and jd}), 18))
    rng.shuffle(rows)
    splits = {'validation': [], 'test': []}
    limits = {'validation': 50, 'test': 150}
    used_resumes = set()
    for cv, jd, label in rows:
        split = 'validation' if jd in validation_jobs else 'test'
        if cv and jd and cv not in used_resumes and len(splits[split]) < limits[split]:
            splits[split].append((cv, jd, label))
            used_resumes.add(cv)
    for split, pairs in splits.items():
        if len(pairs) != limits[split] or len({label for _, _, label in pairs}) != len(LABELS):
            raise ValueError(f'Insufficient labeled CVs for {split}')
    return splits


def score_model(path, splits):
    baseline = SbertBaseline(path)
    baseline.explain(*splits['validation'][0][:2])
    scores, timings = {}, {}
    for split, pairs in splits.items():
        scores[split], timings[split] = [], []
        for cv, jd, _ in pairs:
            start = perf_counter()
            scores[split].append(baseline.explain(cv, jd)['cosine_similarity'])
            timings[split].append((perf_counter() - start) * 1000)
    print(f"Scored {baseline.provenance['model_id']}", flush=True)
    return baseline.provenance, scores, timings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path, required=True)
    parser.add_argument('--l12', type=Path, required=True)
    parser.add_argument('--l6', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()

    seed = 42
    torch.set_num_threads(2)
    splits = sample_pairs(args.data, seed)
    labels = {split: [label for _, _, label in pairs] for split, pairs in splits.items()}
    models, scores, timings = {}, {}, {}
    for name, path in [('l12', args.l12), ('l6', args.l6)]:
        models[name], scores[name], timings[name] = score_model(path, splits)
    scores['ensemble'] = {
        split: (np.array(scores['l12'][split]) + scores['l6'][split]) / 2
        for split in splits
    }
    timings['ensemble'] = {
        split: np.array(timings['l12'][split]) + timings['l6'][split] for split in splits
    }
    results = {}
    for name, values in scores.items():
        thresholds = calibrate(values['validation'], labels['validation'])
        predictions = predict(values['test'], thresholds)
        f1 = f1_score(labels['test'], predictions, labels=list(LABELS.values()),
                      average='macro', zero_division=0)
        correct = int(accuracy_score(labels['test'], predictions, normalize=False))
        results[name] = {
            'thresholds': list(thresholds),
            'f1_macro': f1,
            'correct': correct,
            'wrong': len(labels['test']) - correct,
            'accuracy': correct / len(labels['test']),
            'confusion_matrix': confusion_matrix(
                labels['test'], predictions, labels=list(LABELS.values())).tolist(),
            'mean_ms_per_test_pair': float(np.mean(timings[name]['test'])),
        }
    report = {
        'source': '/'.join(args.data.parts[-3:]),
        'source_sha256': hashlib.sha256(args.data.read_bytes()).hexdigest(),
        'seed': seed,
        'preprocessing': VERSION,
        'threads': torch.get_num_threads(),
        'split': {name: {'label_counts': dict(Counter(labels[name])),
                         'unique_cv': len({cv for cv, _, _ in pairs}),
                         'unique_jd': len({jd for _, jd, _ in pairs})}
                  for name, pairs in splits.items()},
        'label_order': LABELS,
        'models': models,
        'ensemble_weights': {'l12': 0.5, 'l6': 0.5},
        'ensemble_timing': 'sum of paired serial scoring times, excluding model loads',
        'results': results,
    }
    args.output.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(results, indent=2))


if __name__ == '__main__':
    main()
