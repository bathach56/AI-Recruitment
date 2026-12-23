"""Verify the logged results and export the comparison without training again."""
import argparse
import csv
import json
from math import isclose
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def verify(metrics, counts):
    matrix = metrics['confusion_matrix']
    actual = list(map(sum, matrix))
    predicted = list(map(sum, zip(*matrix)))
    if actual != [counts[str(i)] for i in range(3)] or len(predicted) != 3:
        raise ValueError('Wrong class counts')
    tp = [matrix[i][i] for i in range(3)]
    for key, divisors in [('precision', predicted), ('recall', actual),
                          ('f1', [(a + b) / 2 for a, b in zip(actual, predicted)])]:
        score = sum(t / d if d else 0 for t, d in zip(tp, divisors)) / 3
        if not isclose(score, metrics[key + '_macro']):
            raise ValueError(f'Inconsistent {key}')
    return sum(tp)


def compare(out, first, second):
    ce = read(out / 'evaluation.json')
    cfg = ce['provenance']
    history = read(out / 'training_history.json')
    best = max(history, key=lambda row: row['validation_f1_macro'])
    if (best['epoch'] != ce['best_epoch'] or len(history) != ce['epochs']
            or not isclose(ce['validation']['f1_macro'], best['validation_f1_macro'])
            or (ce['early_stopped'] and len(history) - best['epoch'] != cfg['patience'])):
        raise ValueError('Check checkpoint selection or early stopping')
    verify(ce['validation'], cfg['split_label_counts']['validation'])
    for ref in (first, second):
        for key in ('dataset_sha256', 'seed', 'split_label_counts'):
            if ref['provenance'][key] != cfg[key]:
                raise ValueError(f'Different {key}')
    rows = []
    for name, metrics in [('SBERT gốc', second['baseline']), ('SBERT lần 1', first['candidate']),
                          ('SBERT cải tiến', second['candidate']), ('Cross-Encoder', ce['test'])]:
        correct = verify(metrics, cfg['split_label_counts']['test'])
        rows.append([name, metrics['precision_macro'], metrics['recall_macro'], metrics['f1_macro'],
                     correct, sum(cfg['split_label_counts']['test'].values())])
        print(name, correct, f"F1 = {metrics['f1_macro']:.4%}")
    with (out / 'comparison.csv').open('w', newline='', encoding='utf-8-sig') as handle:
        csv.writer(handle).writerows([['model', 'precision_macro', 'recall_macro', 'f1_macro',
                                       'correct', 'test_pairs'], *rows])
    fig, axes = plt.subplots(1, 2, figsize=(9, 3.6), layout='constrained')
    epochs = [r['epoch'] for r in history]
    for ax, metric, title, factor in zip(axes, ['loss', 'f1_macro'], ['Cross-entropy', 'Macro F1 (%)'], [1, 100]):
        ax.axvline(best['epoch'], linestyle='--', color='#8697a5')
        for part, name, color in [('train', 'Huấn luyện', '#204f87'), ('validation', 'Validation', '#008673')]:
            values = [r[part + '_' + metric] * factor for r in history]
            ax.plot(epochs, values, 'o-', color=color, label=name, linewidth=2.3)
        ax.set(xticks=epochs, xlabel='Epoch', title=title)
        ax.grid(axis='y', alpha=.2)
        ax.spines[['top', 'right']].set_visible(False)
        ax.legend(frameon=False, loc='center right')
    fig.savefig(out / 'learning_curve.png', dpi=220)
    plt.close(fig)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cross_encoder', type=Path)
    parser.add_argument('sbert_1', type=Path)
    parser.add_argument('sbert_2', type=Path)
    args = parser.parse_args()
    compare(args.cross_encoder, read(args.sbert_1 / 'evaluation.json'), read(args.sbert_2 / 'evaluation.json'))
