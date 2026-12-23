"""Paired comparison on fixed test pairs, without any fitting or recalibration."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from sklearn.metrics import confusion_matrix

from train_resume_matcher import read_splits, prepare_documents, score_pairs, predict, save_json
from core.sbert_baseline import SbertBaseline


def metrics(m):
    tp = np.diagonal(m, axis1=-2, axis2=-1)
    actual, predicted = m.sum(-1), m.sum(-2)
    p = tp / np.maximum(predicted, 1)
    r = tp / np.maximum(actual, 1)
    f = 2 * tp / np.maximum(actual + predicted, 1)
    return p, r, f


def compare_by_job(truth, predictions, groups, seed=42, repeats=5000):
    """Resample entire JD groups, drawing the same groups for every model."""
    _, ids = np.unique(groups, return_inverse=True)
    n = int(ids.max()) + 1
    draws = np.random.default_rng(seed).integers(0, n, size=(repeats, n))
    runs = {}
    for name, pred in predictions.items():
        grouped = np.zeros((n, 3, 3), dtype=int)
        np.add.at(grouped, (ids, truth, pred), 1)
        runs[name] = metrics(grouped[draws].sum(axis=1))[2].mean(axis=1)
    return {name: np.quantile(values - runs['old'], [.025, .975]).tolist()
            for name, values in runs.items() if name != 'old'}


def main():
    import torch
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('data', 'base', 'old', 'new', 'output'):
        parser.add_argument('--' + key, type=Path, required=True)
    parser.add_argument('--old-validation', type=Path, help='Optional frozen validation cutoffs for old model')
    parser.add_argument('--device', choices=['cpu', 'cuda'], default='cpu')
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Choose a new output file')
    torch.set_num_threads(3)
    reports = [json.loads((p / 'evaluation.json').read_text()) for p in (args.old, args.new)]
    seed = reports[0]['provenance']['seed']
    hashes = {n: hashlib.sha256((args.data / n).read_bytes()).hexdigest()
              for n in ('train.csv', 'test.csv')}
    for report in reports:
        config = report['provenance']
        if config['dataset_sha256'] != hashes or config['seed'] != seed or config['synthetic_smoke']:
            raise ValueError('Incompatible experiments')
    rows = read_splits(args.data, seed)[0]['test']
    truth = np.array([y for _, _, y in rows])
    groups = [jd for _, jd, _ in rows]
    predictions, result = {}, {}
    for key, path, recorded in [('base', args.base, reports[0]['baseline']),
                                ('old', args.old / 'best_model', reports[0]['candidate']),
                                ('new', args.new / 'best_model', reports[1]['candidate'])]:
        model = SbertBaseline(path).model.to(args.device)
        docs = prepare_documents(model, rows)
        scores = score_pairs(model, docs, rows, args.device)
        del model
        predictions[key] = predict(scores, recorded['thresholds'])
        if key == 'old' and args.old_validation:
            validation = json.loads(args.old_validation.read_text(encoding='utf-8'))
            if (validation['epoch'] != reports[0]['best_epoch'] or
                    validation['original']['thresholds'] != recorded['thresholds']):
                raise ValueError('Mismatched validation file')
            cuts = validation['exploratory']['thresholds']
            predictions['old_exact'] = predict(scores, cuts)
            control = confusion_matrix(truth, predictions['old_exact'], labels=[0, 1, 2])
            p, r, f = metrics(control)
            result['old_exact'] = dict(precision=p.tolist(), recall=r.tolist(), f1=f.tolist(),
                                       macro_f1=f.mean(), correct=int(control.trace()),
                                       confusion=control.tolist(), thresholds=cuts)
        cm = confusion_matrix(truth, predictions[key], labels=[0, 1, 2])
        if cm.tolist() != recorded['confusion_matrix']:
            raise ValueError(f'{key}: failed to reproduce confusion matrix')
        p, r, f = metrics(cm)
        result[key] = dict(precision=p.tolist(), recall=r.tolist(), f1=f.tolist(),
                           macro_f1=f.mean(), correct=int(cm.trace()), confusion=cm.tolist())
    before = predictions['old'] == truth
    after = predictions['new'] == truth
    result.update(pairs=len(rows), jobs=len(set(groups)), gained=int((after & ~before).sum()),
                  lost=int((before & ~after).sum()), seed=seed, bootstrap_repeats=5000,
                  delta_vs_old_95=compare_by_job(truth, predictions, groups, seed))
    save_json(args.output, result)
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
