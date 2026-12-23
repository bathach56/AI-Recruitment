"""Offline checks for early stopping, selection and held-out scoring."""
import csv
import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import train_resume_matcher as training


class TinyEncoder(torch.nn.Linear):
    def __init__(self):
        super().__init__(1, 1)

    def save_pretrained(self, folder, **kwargs):
        Path(folder).mkdir()
        (Path(folder) / 'weights.txt').write_text(str(self.weight.item()))


class TrainingTests(unittest.TestCase):
    def test_mse_and_frozen_thresholds(self):
        rows = [('a', 'b', i) for i in range(3)]
        with patch.object(training, 'calibrate', side_effect=AssertionError('Threshold leak')):
            metrics = training.score_metrics([0, .5, 1], rows, (.25, .75))
            self.assertEqual(metrics['loss'], 0)
            self.assertEqual(metrics['f1_macro'], 1)
            self.assertAlmostEqual(training.score_metrics([0, .5, .5], rows, (.25, .75))['loss'], 1/12)
        with self.assertRaises(ValueError):
            training.score_metrics([0, .5, float('nan')], rows)

    def test_calibration_never_uses_test(self):
        splits = training.smoke_splits()
        with (patch.object(training, 'prepare_documents', return_value={}),
              patch.object(training, 'score_pairs', return_value=[1, .5, 0]) as score,
              patch.object(training, 'calibrate', side_effect=AssertionError('Threshold leak'))):
            metrics = training.evaluate(None, splits, 'cpu', (.25, .75))
            self.assertEqual(metrics['f1_macro'], 1)
            self.assertEqual(score.call_count, 1)
            self.assertIs(score.call_args.args[2], splits['test'])

    def test_patience_resets_then_stops_and_preserves_first_best(self):
        model = TinyEncoder()
        splits = training.smoke_splits()
        del splits['test']
        args = SimpleNamespace(seed=42, epochs=9, patience=2, device='cpu', batch_size=1, bf16=False)
        sequence = iter([[.5, .5, .5], [.5, .5, .5], [1, .5, 0], [1, .5, 0], [0, .5, 1]])

        def step(*_):
            with torch.no_grad():
                model.weight.fill_(step.counter)
            step.counter += 1
            return .25

        step.counter = 1

        def score(encoder, docs, rows, device):
            return next(sequence) if rows is splits['validation'] else [1, .5, 0]

        with (TemporaryDirectory() as temp,
              patch.object(training, 'prepare_documents', return_value={}),
              patch.object(training, 'train_epoch', side_effect=step),
              patch.object(training, 'score_pairs', side_effect=score),
              patch('training_plots.plot_curves') as draw,
              patch('builtins.print')):
            out = Path(temp)
            ckpt = out / 'best_model'
            history, best = training.fit(model, splits, args, out, ckpt, {})
            self.assertEqual(draw.call_count, 5)
            self.assertEqual(len(history), 5)
            self.assertEqual(best['epoch'], 3)
            self.assertEqual([r['epochs_without_improvement'] for r in history], [0, 1, 0, 1, 2])
            self.assertEqual(float((ckpt / 'weights.txt').read_text()), 3)
            self.assertEqual(json.loads((ckpt / 'provenance.json').read_text())['epochs'], 3)
            self.assertEqual(json.loads((out / 'training_history.json').read_text()), history)
            with (out / 'training_history.csv').open(encoding='utf-8-sig') as handle:
                self.assertEqual(len(list(csv.DictReader(handle))), 5)

    def test_batch_splitting_preserves_pairs_and_order(self):
        rows = [('a', 'b', 2), ('b', 'c', 1), ('a', 'b', 0), ('a', 'b', 1)]
        docs = {key: {'input_ids': [0] * length} for key, length in [('a', 1), ('b', 1), ('c', 8)]}
        self.assertEqual(list(training.split_batch(rows, docs, 4)), [rows[:1], rows[1:2], rows[2:]])

    def test_exact_grid_including_tied_scores(self):
        from sklearn.metrics import f1_score
        scores = [.1, .1, .2, .22, .4, .4, .8, .9, .99]
        labels = [1, 0, 0, 1, 2, 1, 2, 0, 2]
        grid = sorted(set([-1.01, *scores, 1.01]))

        def f1(cuts):
            return f1_score(labels, training.predict(scores, cuts), average='macro', zero_division=0)

        cuts = training.calibrate_exact(scores, labels)
        self.assertAlmostEqual(f1(cuts), max(f1((a, b)) for a in grid for b in grid if a <= b))
        with self.assertRaises(ValueError):
            training.calibrate_exact([float('nan')], [1])

    def test_hard_negatives_use_only_high_scoring_train_negatives(self):
        rows = [('cv', 'jd', label) for label in [0, 0, 0, 0, 0, 1, 2]]
        normal = training.training_weights(rows)
        self.assertGreater(normal[5], normal[0])
        self.assertEqual(normal[5], normal[6])
        weights = training.training_weights(rows, [.1, .1, .15, .8, .3, .9, .95])
        self.assertAlmostEqual(sum(weights), len(rows))
        self.assertAlmostEqual(weights[3] / weights[0], 1.5)
        self.assertAlmostEqual(weights[6] / weights[0], normal[6] / normal[0])
        with self.assertRaises(ValueError):
            training.training_weights(rows, [.2])

    def test_existing_output_rejected(self):
        with (TemporaryDirectory() as temp,
              patch.object(sys, 'argv', ['train', '--base', temp, '--run-dir', temp]),
              patch('sys.stderr')):
            with self.assertRaises(SystemExit) as error:
                training.main()
            self.assertEqual(error.exception.code, 2)


if __name__ == '__main__':
    unittest.main()
