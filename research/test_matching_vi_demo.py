"""Run the local API on Vietnamese demo pairs without reading labels."""
import argparse
import csv
import hashlib
import json
import math
import re
import statistics
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'ai-service'))
from api import create_app, sbert_model_path
from core.hybrid import DEFAULT_WEIGHTS, VERSION
from core.structured_matching import VERSION as STRUCTURED_VERSION

IT = 'bilingual_pilot_v1'
FIVE = 'annotation_trial_20_vi_v1'
# The five-sector metadata has titles only. Transcribe explicit requirements
# from each JD before scoring. Docker is preferred, Kubernetes is not required.
FIVE_JOBS = {
    'JD_001': (2, ['B2B', 'CRM', 'Excel', 'đàm phán', 'thuyết trình', 'chăm sóc khách hàng', 'làm việc nhóm'], []),
    'JD_002': (2, ['UI/UX', 'Figma', 'UX Research', 'wireframe', 'prototype', 'design system', 'kiểm thử khả dụng'], []),
    'JD_003': (2, ['C#', 'ASP.NET Core', 'SQL Server', 'Entity Framework Core', 'Git', 'REST API',
                   'phân quyền theo vai trò', 'kiểm tra dữ liệu', 'kiểm thử đơn vị'], ['Docker']),
    'JD_004': (1, ['SEO', 'content marketing', 'Google Ads', 'Google Analytics', 'Excel', 'theo dõi chuyển đổi',
                   'viết nội dung', 'nghiên cứu từ khóa', 'phối hợp nhóm'], []),
    'JD_005': (2, ['SQL', 'Python', 'Pandas', 'Excel', 'Power BI', 'làm sạch dữ liệu', 'thống kê mô tả',
                   'trực quan hóa dữ liệu', 'giải thích kết quả', 'kiểm tra chất lượng', 'bảo mật thông tin'], []),
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def save(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8')


def prepare(dataset, expected):
    folder = ROOT / 'data' / dataset
    manifest = read(folder / 'manifest.json')
    meta = read(folder / 'jd_metadata.json')
    with (folder / 'pairs.csv').open(encoding='utf-8-sig', newline='') as f:
        pairs = [p for p in csv.DictReader(f) if p['language'] == 'vi']
    if len(pairs) != expected or len({(p['cv_group'], p['jd_group']) for p in pairs}) != expected:
        raise ValueError('Unexpected pair list')
    hashes = {name: sha(folder / name) for name in ('pairs.csv', 'jd_metadata.json', 'manifest.json')}
    jobs, texts = {}, {}
    for pair in pairs:
        for key in ('cv', 'jd'):
            name = pair[key + '_text_path']
            if name != 'vi/' + pair[key + '_group'] + '.txt':
                raise ValueError(name)
            if name not in hashes:
                hashes[name] = sha(folder / name)
                if hashes[name] != manifest['text_hashes'][name]:
                    raise ValueError('Text changed: ' + name)
                texts[name] = (folder / name).read_text(encoding='utf-8-sig')
        jid = pair['jd_group']
        if dataset == IT:
            jd = meta[jid]
            years, skills, extra = jd['experience_years_required'], jd['required_skills'], jd['nice_to_have_skills']
        else:
            years, skills, extra = FIVE_JOBS[jid]
        jobs[jid] = dict(job_experience_years_required=years, required_skills=skills, nice_to_have_skills=extra)
    return pairs, texts, dict(jobs=jobs, sha256=hashes, synthetic=manifest['synthetic'],
                              criteria_source='jd_metadata.json' if dataset == IT else 'manual from JD requirements')


def posted_job(dataset, raw, settings):
    """JD v1. Return the stored fields and the expected AI payload independently of scores."""
    parts = raw.strip().split('\n\n')
    if dataset == IT:
        title, description, requirements, skills, years = parts
        if skills.split(',') != settings['required_skills']:
            raise ValueError('JD skill list differs from metadata')
    elif dataset == FIVE:
        title, description, requirements = parts
        title = title.removeprefix('Vị trí: ')
        description = description.removeprefix('MÔ TẢ CÔNG VIỆC\n')
        requirements = requirements.removeprefix('YÊU CẦU\n')
        skills = ','.join(settings['required_skills'])
        years = str(settings['job_experience_years_required']) + ' năm'
    else:
        raise ValueError('Unsupported JD format')
    text = f'{description}\n\nYêu cầu ứng viên:\n{requirements}\n\nKinh nghiệm: {years}'
    if settings['nice_to_have_skills']:
        requirements += '\nKỹ năng ưu tiên: ' + ', '.join(settings['nice_to_have_skills'])
    return dict(fields=[title, description, requirements, skills, years],
                payload=dict(job_title=title, job_description=text, **settings))


def score(client, dataset, pair, texts, config, index, include_tfidf=False):
    jid = pair['jd_group']
    payload = dict(cv_text=texts[pair['cv_text_path']], job_description=texts[pair['jd_text_path']],
                   **config['jobs'][jid])
    if 'posted_jobs_v1' in config:
        payload.update(config['posted_jobs_v1'][jid]['payload'])
    results = {}
    # Alternate order to avoid always timing the same model first.
    modes = ['Sentence-BERT', 'Hybrid']
    if include_tfidf:
        modes.append('TF-IDF')
    for model in (modes if index % 2 == 0 else modes[::-1]):
        response = client.post('/api/ai/match', json=dict(payload, model_type=model))
        response.raise_for_status()
        results[model] = response.json()
    s, h = (results[m]['explanation'] for m in modes[:2])
    for d in [s, h['semantic']]:
        if d['experiment'] != 'resume-fit-v2' or d['epochs'] != 3 or d['synthetic_smoke']:
            raise ValueError('Unexpected checkpoint')
    if not math.isclose(s['overall_score'], h['scores']['semantic'], abs_tol=1e-5):
        raise ValueError('Semantic score mismatch')
    if h['normalized_weights'] != DEFAULT_WEIGHTS:
        raise ValueError('Unexpected weights')
    req = h['skills']['requirements']
    extra = {}
    if include_tfidf:
        t = results['TF-IDF']['explanation']
        extra.update(tfidf=t['overall_score'], tfidf_cosine=t['cosine_similarity'],
                     tfidf_ms=t['processing_time_ms'], years=h['experience']['candidate_years'])
    return dict(dataset=dataset, pair=pair['pair_id'], cv=pair['cv_group'], jd=jid, **extra,
                cosine=s['cosine_similarity'], sbert=s['overall_score'], hybrid=h['overall_score'],
                skills=h['scores']['skills'], experience=h['scores']['experience'], status=h['status'],
                missing='|'.join(h['missing_components']), review_required=h['review_required'],
                matched='|'.join(r['requirement'] for r in req if r['status'] == 'matched'),
                unknown='|'.join(r['requirement'] for r in req if r['normalized'] is None),
                needs_review='|'.join(r['requirement'] for r in req if r['status'] == 'needs_review'),
                not_found='|'.join(r['requirement'] for r in req if r['status'] == 'not_found'),
                sbert_ms=s['processing_time_ms'], hybrid_ms=h['processing_time_ms'])


def summarize(rows):
    paired = [r for r in rows if r['status'] == 'computed']
    result = dict(pairs=len(rows), paired=len(paired), cvs=len({(r['dataset'], r['cv']) for r in rows}),
                  jds=len({(r['dataset'], r['jd']) for r in rows}), review=sum(r['review_required'] for r in rows),
                  unknown_requirements_pairs=sum(bool(r['unknown']) for r in rows))
    if paired:
        fields = ['sbert', 'hybrid', 'skills', 'experience', 'sbert_ms', 'hybrid_ms']
        if 'tfidf' in paired[0]:
            fields.extend(['tfidf', 'tfidf_ms'])
        for key in fields:
            values = [r[key] for r in paired]
            result[key] = dict(mean=statistics.mean(values), minimum=min(values), maximum=max(values))
        result['delta'] = result['hybrid']['mean'] - result['sbert']['mean']
        result['hybrid_higher'] = sum(r['hybrid'] > r['sbert'] for r in paired)
    return result


def main(out, split_years, include_tfidf=False, posted_jd=False):
    inputs = {ds: prepare(ds, n) for ds, n in [(IT, 18), (FIVE, 20)]}
    if posted_jd:
        for dataset, (_, texts, spec) in inputs.items():
            spec['posted_jobs_v1'] = {
                jid: posted_job(dataset, texts['vi/' + jid + '.txt'], settings)
                for jid, settings in spec['jobs'].items()}
    if split_years:
        for _, texts, spec in inputs.values():
            spec['normalized_cv_sha256'] = {}
            for name, raw in texts.items():
                if not name.startswith('vi/CV_'):
                    continue
                value, count = re.subn(r'(?m)^(Tổng kinh nghiệm: \d+(?:[.,]\d+)? năm\.)[ \t]+(?=\S)',
                                       r'\1\n', raw)
                if count != 1 or value.split() != raw.split():
                    raise ValueError(f'Expected one explicit total field in {name}')
                texts[name] = value
                spec['normalized_cv_sha256'][name] = hashlib.sha256(value.encode()).hexdigest()
    model = sbert_model_path()
    config = dict(started_utc=datetime.now(timezone.utc).isoformat(), datasets={k: v[2] for k, v in inputs.items()},
                  checkpoint=read(model / 'provenance.json'), model_sha256=sha(model / 'model.safetensors'),
                  taxonomy_sha256=sha(ROOT / 'data/skills_taxonomy.json'), hybrid=VERSION,
                  weights=DEFAULT_WEIGHTS, language='vi', endpoint='/api/ai/match', split_years=split_years,
                  structured=STRUCTURED_VERSION,
                  method='in-process TestClient, nonempty CV lines, model processing ms, no labels or thresholds')
    out.mkdir(parents=True, exist_ok=False)
    save(out / 'config.json', config)
    records = []
    start = perf_counter()
    with TestClient(create_app()) as client, (out / 'pairs.csv').open('w', encoding='utf-8-sig', newline='') as f:
        client.get('/health').raise_for_status()
        if include_tfidf:
            config['tfidf'] = client.app.state.engine.tfidf.metadata()
        warm = client.post('/api/ai/match', json=dict(cv_text='Python. Tổng kinh nghiệm: 2 năm.',
            job_description='Lập trình Python', required_skills=['Python'], job_experience_years_required=2,
            model_type='Hybrid'))
        warm.raise_for_status()
        semantic = warm.json()['explanation']['semantic']
        config.update(runtime=semantic['versions'], device=semantic['device'], warmup_pairs=1,
                      preprocessing=semantic['preprocessing_version'], skill_weights=warm.json()['explanation']['skills']['weights'])
        save(out / 'config.json', config)
        for dataset, (pairs, texts, spec) in inputs.items():
            for i, pair in enumerate(pairs):
                row = score(client, dataset, pair, texts, spec, i, include_tfidf)
                if not records:
                    writer = csv.DictWriter(f, fieldnames=list(row))
                    writer.writeheader()
                records.append(row)
                writer.writerow(row)
                f.flush()
            print(dataset, Counter(r['status'] for r in records if r['dataset'] == dataset), flush=True)
    result = {}
    for name in inputs:
        rows = [r for r in records if r['dataset'] == name]
        result[name] = summarize(rows)
        result[name]['by_job'] = {job: summarize([r for r in rows if r['jd'] == job])
                                  for job in sorted({r['jd'] for r in rows})}
    save(out / 'summary.json', dict(datasets=result, all_pairs=summarize(records),
                                    elapsed_seconds=perf_counter()-start, finished_utc=datetime.now(timezone.utc).isoformat()))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run-dir', required=True, type=Path)
    parser.add_argument('--split-years', action='store_true', help='Separate the explicit total field at its full stop')
    parser.add_argument('--include-tfidf', action='store_true')
    parser.add_argument('--posted-jd', action='store_true', help='Use JD v1 as stored by the recruiter web form')
    args = parser.parse_args()
    main(args.run_dir, args.split_years, args.include_tfidf, args.posted_jd)
