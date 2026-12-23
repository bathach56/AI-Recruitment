"""Independent lexical and semantic classifier for the resume-fit experiment.

Uses the frozen multilingual encoder, not the web application's Hybrid formula.
"""
import argparse
import hashlib
from pathlib import Path
from time import perf_counter

import joblib
import numpy as np
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

from train_resume_matcher import (LABELS, calibrate_exact, read_splits, save_json,
                                  score_metrics)
from core.sbert_baseline import SbertBaseline, chunk_text
from core.tfidf_baseline import tokenize


def doc_list(rows):
    return list(dict.fromkeys(text for cv, jd, _ in rows for text in (cv, jd)))


def encode(model, texts):
    groups, chunks, weights = [], [], []
    specials = model.tokenizer.num_special_tokens_to_add(False)
    for text in texts:
        group = chunk_text(text, model.tokenizer, model.max_seq_length)
        start = len(chunks)
        chunks.extend(c['text'] for c in group)
        weights.extend(max(1, c['token_count'] - specials) for c in group)
        groups.append(slice(start, len(chunks)))
    vec = model.encode(chunks, normalize_embeddings=True, convert_to_numpy=True,
                       show_progress_bar=False, batch_size=32)
    pooled = normalize(np.array([np.average(vec[g], axis=0, weights=weights[g]) for g in groups]))
    return pooled, [vec[g] for g in groups]


def features(rows, model, tfidf, centers=None):
    texts = doc_list(rows)
    indices = {t: i for i, t in enumerate(texts)}
    cv, jd = np.array([(indices[c], indices[j]) for c, j, _ in rows]).T
    vecs, chunks = encode(model, texts)
    if centers is None:
        centers = [vecs[np.unique(ids)].mean(axis=0) for ids in (cv, jd)]
    centered = [normalize(vecs[ids] - center) for ids, center in zip((cv, jd), centers)]
    columns = {
        'global_cosine': (vecs[cv] * vecs[jd]).sum(1),
        'centered_cosine': (centered[0] * centered[1]).sum(1),
    }
    local = []
    for c, j in zip(cv, jd):
        sims = chunks[c] @ chunks[j].T
        local.append([sims.max(), sims.mean(), sims.std(), sims.max(0).mean(),
                      sims.max(1).mean(), sims[0].max(), sims[:, 0].max(), sims[0, 0]])
    for name, col in zip(['max', 'mean', 'sd', 'jd_coverage', 'cv_coverage',
                          'cv_lead', 'jd_lead', 'both_leads'], zip(*local)):
        columns['chunk_' + name] = col
    leads = [' '.join(t.split()[:30]) for t in texts]
    for name, vectorizer in tfidf.items():
        full = vectorizer.transform(texts)
        lead = vectorizer.transform(leads)
        left, right = full[cv], full[jd]
        common = left.multiply(right)
        columns[name + '_cosine'] = np.asarray(common.sum(1)).ravel()
        columns[name + '_cv_lead'] = np.asarray(lead[cv].multiply(right).sum(1)).ravel()
        columns[name + '_jd_lead'] = np.asarray(lead[jd].multiply(left).sum(1)).ravel()
        columns[name + '_max_product'] = common.max(axis=1).toarray().ravel()
        columns[name + '_shared'] = common.getnnz(axis=1)
        for role, matrix in [('cv', left), ('jd', right)]:
            columns[name + '_' + role + '_coverage'] = np.asarray(
                matrix.power(2).multiply(common.sign()).sum(1)).ravel()
    return np.column_stack(list(columns.values())), list(columns), centers


def ordinal_scores(clf, x):
    # Expected relevance under the three predicted classes, on the same 0..1 scale.
    return (clf.predict_proba(x) @ np.array([0., .5, 1.])).tolist()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path, required=True)
    parser.add_argument('--base', type=Path, required=True)
    parser.add_argument('--run-dir', type=Path, required=True)
    parser.add_argument('--seed', type=int, default=42)
    args = parser.parse_args()
    out = args.run_dir
    out.mkdir(parents=True, exist_ok=False)
    import torch
    import sklearn
    torch.set_num_threads(4)
    splits, discarded = read_splits(args.data, args.seed)
    for rows in splits.values():
        if set(y for _, _, y in rows) != set(LABELS.values()):
            raise ValueError('Missing labels')
    base = SbertBaseline(args.base)
    start = perf_counter()
    train = splits['train']
    texts = doc_list(train)
    tfidf = {}
    for name, ngram in [('word', (1, 1)), ('phrase', (2, 2))]:
        tfidf[name] = TfidfVectorizer(tokenizer=tokenize, token_pattern=None, lowercase=False,
                                      ngram_range=ngram, sublinear_tf=True, min_df=2, max_df=.8).fit(texts)
    print('Encoding train documents', len(texts), flush=True)
    x, names, centers = features(train, base.model, tfidf)
    clf = ExtraTreesClassifier(n_estimators=400, min_samples_leaf=8,
                               class_weight='balanced', random_state=args.seed, n_jobs=2)
    clf.fit(x, [r[2] for r in train])
    print('Calibrating on validation', flush=True)
    val = splits['validation']
    valid_x, _, _ = features(val, base.model, tfidf, centers)
    scores = ordinal_scores(clf, valid_x)
    cuts = calibrate_exact(scores, [r[2] for r in val])
    validation = score_metrics(scores, val, cuts)
    joblib.dump(dict(tfidf=tfidf, centers=centers, classifier=clf, thresholds=cuts,
                     feature_names=names, encoder=base.provenance), out / 'classifier.joblib', compress=3)
    meta = dict(seed=args.seed, encoder=base.provenance, sklearn=sklearn.__version__,
                classes=LABELS, params=clf.get_params(), feature_names=names,
                dataset_sha256={n: hashlib.sha256((args.data / n).read_bytes()).hexdigest()
                                for n in ('train.csv', 'test.csv')},
                counts={k: len(rows) for k, rows in splits.items()}, discarded=discarded,
                training_and_calibration_seconds=perf_counter() - start,
                validation=validation, test_used_for_selection=False)
    save_json(out / 'training.json', meta)
    print('Validation', validation, flush=True)
    start = perf_counter()
    test = splits['test']
    test_x, _, _ = features(test, base.model, tfidf, centers)
    test_metrics = score_metrics(ordinal_scores(clf, test_x), test, cuts)
    save_json(out / 'evaluation.json', {**meta, 'test': test_metrics, 'test_seconds': perf_counter() - start})
    print('Test', test_metrics, flush=True)


if __name__ == '__main__':
    main()
