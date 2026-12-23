"""Reproduce the earlier Hybrid rule and measure a recall-first alternative on draft labels."""
import argparse
import json
import math
import statistics
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter

from vi_pilot_agreement import (ROOT, SPLITS, DRAFTS, digest, read_csv, csv_out,
                                index, metrics, choose_threshold)


def recall_threshold(validation):
    """Highest integer cut that retains every positive on validation."""
    positives = [r['score'] for r in validation if r['label'] == 1]
    if not positives:
        raise ValueError('Cannot calibrate recall without a positive label')
    return math.floor(min(positives))


def load_samples(run, baseline):
    meta = json.loads((baseline / 'ai_draft/metrics.json').read_text(encoding='utf-8'))
    if meta['source'] != 'AI_DRAFT_ONLY' or meta['splits'] != SPLITS:
        raise ValueError('Expected the original pilot and AI labels')
    for f in ('config.json', 'pairs.csv'):
        if digest(baseline / f) != meta['hashes'][f]:
            raise ValueError('Baseline changed: ' + f)
    cfg, previous = [json.loads((p/'config.json').read_text(encoding='utf-8')) for p in (run, baseline)]
    for k in ['weights','model_sha256','taxonomy_sha256','datasets','preprocessing','split_years','structured','hybrid']:
        if cfg[k] != previous[k]:
            raise ValueError('Changed setting: ' + k)
    old = {r['pair']: r for r in read_csv(baseline/'pairs.csv')}
    rows = read_csv(run/'pairs.csv')
    if len(rows) != len(old) or set(old) != {r['pair'] for r in rows}:
        raise ValueError('Inconsistent pair IDs')
    labels = {}
    for ds, name in zip(SPLITS, DRAFTS):
        path = ROOT/'data'/ds/name
        if digest(path) != meta['hashes'][ds + '/' + name]:
            raise ValueError('Label file changed')
        labels[ds] = index(path, [k for k,r in old.items() if r['dataset']==ds])
    samples = []
    for r in rows:
        ref = old[r['pair']]
        if any(r[k] != ref[k] for k in ('dataset','cv','jd')) or r['status'] != 'computed':
            raise ValueError('Unexpected or incomplete pair')
        score = float(r['hybrid'])
        if not 0 <= score <= 100 or not math.isclose(score, float(ref['hybrid']),abs_tol=1e-5):
            raise ValueError('Score drift: ' + r['pair'])
        label = labels[r['dataset']][r['pair']]['label']
        samples.append(dict(pair=r['pair'], dataset=r['dataset'], jd=r['jd'], split=SPLITS[r['dataset']],
                            label=None if label=='uncertain' else int(label), score=score,
                            elapsed_ms=float(r['hybrid_ms'])))
    return samples, meta


def study(run, baseline, out):
    start = perf_counter()
    rows, meta = load_samples(run, baseline)
    parts = {s:[r for r in rows if r['split']==s and r['label'] is not None] for s in SPLITS.values()}
    validation = parts['validation']
    old = choose_threshold(validation)
    new = recall_threshold(validation)
    stability = {jd:recall_threshold([r for r in validation if r['jd'] != jd])
                 for jd in sorted({r['jd'] for r in validation})}
    sweep, comparison = [], {}
    for name, samples in parts.items():
        if {r['label'] for r in samples} != {0,1}:
            raise ValueError('Both classes required')
        grid = [metrics(samples, t) for t in range(101)]
        original = meta['methods']['hybrid'][name]
        if old != original['threshold'] or grid[old]['confusion_matrix'] != original['confusion_matrix']:
            raise ValueError('Did not reproduce baseline')
        comparison[name] = dict(original=grid[old], recall_first=grid[new])
        for m in grid:
            sweep.append(dict(split=name, threshold=m['threshold'], n=m['computed'], **m['confusion_matrix'],
                              precision=m['precision'], recall=m['recall'], f1=m['f1']))
    for r in rows:
        r.update(pred_original=int(r['score'] >= old), pred_recall_first=int(r['score'] >= new))
        if r['label'] is None:
            r['label'] = 'uncertain'
    result = dict(utc=datetime.now(timezone.utc).isoformat(), source=meta['source'],
                  purpose='Exploratory comparison on previously viewed synthetic data. No production changes.',
                  selection='Validation only. Original: maximize F1. Alternative: highest integer with full recall.',
                  decision='predict 1 when unrounded score >= threshold', excluded=meta['skipped'],
                  original_threshold=old, recall_first_threshold=new, validation_leave_one_jd_out=stability,
                  unchanged_scores=len(rows), comparison=comparison,
                  input_sha256={f:digest(run/f) for f in ('config.json','pairs.csv')},
                  reference_hashes=meta['hashes'], mean_inference_ms=statistics.mean(r['elapsed_ms'] for r in rows),
                  threshold_analysis_seconds=perf_counter()-start)
    out.mkdir(parents=True, exist_ok=False)
    csv_out(out/'sweep.csv', sweep)
    csv_out(out/'decisions.csv', rows)
    (out/'comparison.json').write_text(json.dumps(result,indent=2,ensure_ascii=False,allow_nan=False), encoding='utf-8')
    print(old,new,stability)
    print(json.dumps(comparison,indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run', type=Path)
    parser.add_argument('--baseline', type=Path, default=ROOT/'research/runs/vi_three_02')
    args = parser.parse_args()
    study(args.run,args.baseline,args.run/'thresholds')
