"""Pilot agreement on synthetic Vietnamese examples only. Never writes reviewer files."""
import argparse
import csv
import hashlib
import json
import math
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'research/bilingual'))
from evaluate import choose_threshold, metrics
from workflow import read_csv

SPLITS = {'bilingual_pilot_v1': 'validation', 'annotation_trial_20_vi_v1': 'test'}
DRAFTS = ['reviewer_ai_draft_vi.csv', 'reviewer_ai_draft.csv']
MODELS = ('tfidf', 'sbert', 'hybrid')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def csv_out(path, rows):
    with path.open('x', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def index(path, keys):
    rows = read_csv(path)
    result = {r['pair_id']: r for r in rows}
    if len(result) != len(rows) or set(result) != set(keys):
        raise ValueError(f'Unexpected IDs or duplicates in {path}')
    return result


def human_labels(folder, keys):
    a, b, decisions = [index(folder / f, keys) for f in ('reviewer_a.csv', 'reviewer_b.csv', 'adjudication.csv')]
    for key in keys:
        for r in (a[key], b[key]):
            if r['label'] not in ('0', '1', 'uncertain') or not all(r[k].strip() for k in
                    ('reviewer_id', 'domain_evidence', 'skill_evidence', 'experience_evidence', 'notes')):
                raise ValueError('Incomplete independent review: ' + key)
        ids = {r[key]['reviewer_id'].strip().casefold() for r in (a, b)}
        if len(ids) != 2 or 'ai_draft' in ids:
            raise ValueError('Expected two distinct reviewers')
        d = decisions[key]
        if (not d['rationale'].strip() or not d['adjudicator_id'].strip()
                or d['adjudicator_id'].strip().casefold() == 'ai_draft'
                or d['final_label'] not in ('0', '1', 'uncertain')):
            raise ValueError('Incomplete adjudication: ' + key)
    return {k: d['final_label'] for k, d in decisions.items()}


def evaluate(run, out, review):
    config = json.loads((run / 'config.json').read_text(encoding='utf-8'))
    if config['split_years'] or config['weights'] != dict(semantic=.5, skills=.3, experience=.2):
        raise ValueError('Expected unmodified CV text and default weights')
    rows = read_csv(run / 'pairs.csv')
    hashes = {'pairs.csv': digest(run / 'pairs.csv'), 'config.json': digest(run / 'config.json')}
    expected, groups, draft = {}, {}, {}
    for ds, name in zip(SPLITS, DRAFTS):
        data = ROOT / 'data' / ds
        spec = config['datasets'][ds]
        if not spec['synthetic']:
            raise ValueError('Only synthetic pilot data supported')
        for f, sha in spec['sha256'].items():
            if digest(data / f) != sha:
                raise ValueError('Stale input: ' + f)
        pairs = [p for p in read_csv(data / 'pairs.csv') if p['language'] == 'vi']
        keys = [p['pair_id'] for p in pairs]
        if not review:
            source = index(data / name, keys)
            if any(r['reviewer_id'] != 'ai_draft' or r['label'] not in ('0', '1', 'uncertain') for r in source.values()):
                raise ValueError('Expected draft labels')
            draft.update({k: r['label'] for k, r in source.items()})
            hashes[ds + '/' + name] = digest(data / name)
        groups[ds] = set()
        for pair in pairs:
            key = pair['pair_id']
            if key in expected:
                raise ValueError('Duplicate key: ' + key)
            expected[key] = (ds, pair['cv_group'], pair['jd_group'])
            for k in ('cv_text_path', 'jd_text_path'):
                text = (data / pair[k]).read_text(encoding='utf-8-sig')
                groups[ds].add(' '.join(text.casefold().split()))
    if set.intersection(*groups.values()):
        raise ValueError('Exact document overlap between validation and test')
    if len(rows) != len(expected) or set(expected) != {r['pair'] for r in rows}:
        raise ValueError('Scores do not cover exactly the original pairs')
    if review:
        labels = human_labels(review, expected)
        for f in ('reviewer_a.csv', 'reviewer_b.csv', 'adjudication.csv'):
            hashes[f] = digest(review / f)
    else:
        labels = draft
    for r in rows:
        if expected[r['pair']] != (r['dataset'], r['cv'], r['jd']) or r['status'] != 'computed':
            raise ValueError('Invalid or incomplete score')
        if not all(0 <= float(r[k]) <= 100 for k in MODELS):
            raise ValueError('Invalid score')
        if not math.isclose(float(r['hybrid']), sum(float(r[k])*w for k,w in
                            [('sbert',.5),('skills',.3),('experience',.2)]), abs_tol=1e-5):
            raise ValueError('Invalid Hybrid decomposition')
        r['split'] = SPLITS[r['dataset']]
        r['label'] = labels[r['pair']]
    result = dict(timestamp_utc=datetime.now(timezone.utc).isoformat(),
                  source='adjudicated_pilot' if review else 'AI_DRAFT_ONLY', synthetic=True,
                  warning='Agreement only. Previously seen synthetic examples. No independent accuracy estimate.',
                  hashes=hashes, splits=SPLITS, positive_label=1,
                  policy='predict 1 if score >= threshold. Grid 0..100, maximize validation F1 then recall, '
                         'then nearest 50 then lower. Exclude uncertain for every method.',
                  counts={s: Counter(r['label'] for r in rows if r['split']==s) for s in SPLITS.values()},
                  skipped=[r['pair'] for r in rows if r['label']=='uncertain'], methods={})
    for s in SPLITS.values():
        if not all(result['counts'][s][k] for k in ('0', '1')):
            raise ValueError('Both labels required in ' + s)
    for m in MODELS:
        def samples(split):
            return [dict(label=int(r['label']), score=float(r[m]), elapsed_ms=float(r[m+'_ms']))
                    for r in rows if r['split']==split and r['label']!='uncertain']
        validation = samples('validation')
        threshold = choose_threshold(validation)
        result['methods'][m] = dict(validation=metrics(validation,threshold), test=metrics(samples('test'),threshold),
                                  all38_mean_ms=mean(float(r[m+'_ms']) for r in rows))
        for r in rows:
            r[m+'_prediction'] = int(float(r[m]) >= threshold)
    out.mkdir(parents=True, exist_ok=False)
    csv_out(out/'predictions.csv', rows)
    (out/'metrics.json').write_text(json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False), encoding='utf-8')
    print(result['source'], result['counts'], result['skipped'])
    for name, method in result['methods'].items():
        test = method['test']
        print(name, test['threshold'], test['confusion_matrix'], test['precision'],test['recall'],test['f1'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run', type=Path)
    parser.add_argument('out', type=Path)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--ai-draft', action='store_true')
    source.add_argument('--review', type=Path, help='Completed blind review and adjudication folder')
    args = parser.parse_args()
    evaluate(args.run, args.out, args.review)
