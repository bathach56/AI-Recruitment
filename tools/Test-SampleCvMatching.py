"""Exercise real multipart matching with local models; not a quality benchmark."""
import argparse
import hashlib
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend test'))
from fastapi.testclient import TestClient
from api import create_app

cli = argparse.ArgumentParser()
cli.add_argument('folder', type=Path)
cli.add_argument('--output', type=Path, default=ROOT / '.local-run/sample-cv-matching.json')
args = cli.parse_args()
jd_path = ROOT / 'data/development_v1/jds/JOB_001.txt'
jd = jd_path.read_text(encoding='utf-8')
request = dict(job_title=jd.splitlines()[0], job_description=jd,
               required_skills=['C#', 'ASP.NET Core', 'Entity Framework Core', 'SQL Server', 'RESTful API'],
               nice_to_have_skills=['Docker', 'Kubernetes', 'Redis', 'Message Queue', 'Microservices', 'Unit Testing'],
               job_experience_years_required=4.5)
report = dict(created_at=datetime.now(timezone.utc).isoformat(), folder=str(args.folder.resolve()),
              purpose='Functional regression using real local models; not accuracy evaluation',
              jd=str(jd_path.relative_to(ROOT)), jd_sha256=hashlib.sha256(jd_path.read_bytes()).hexdigest(),
              request=request, files=[])
paths = sorted(args.folder.glob('*.pdf'))
if not paths:
    raise SystemExit('No PDF files in folder')
with TestClient(create_app()) as client:
    health = client.get('/health')
    if health.status_code != 200:
        raise SystemExit(f'Local matching models unavailable: HTTP {health.status_code}')
    for index, path in enumerate(paths, 1):
        content = path.read_bytes()
        item = dict(name=path.name, sha256=hashlib.sha256(content).hexdigest(), size_bytes=len(content),
                    old_header_accepted=content.startswith(b'%PDF-'), results=[])
        for model in ('TF-IDF', 'Sentence-BERT', 'Hybrid'):
            response = client.post('/api/ai/match-file', files={'file': (path.name, content, 'application/pdf')},
                                   data={'request_json': json.dumps(dict(request, model_type=model))})
            data = response.json()
            result = dict(model=model, http_status=response.status_code)
            if response.status_code == 200:
                result.update(status=data['status'], score=data['overall_score'], breakdown=data['breakdown'],
                              text_characters=len(data['document']['raw_text']), parser=data['document']['parser'],
                              warnings=data['document']['warnings'], processing_time_ms=data['processing_time_ms'])
                assert data['success'] and data['model_used'] == model
                assert (data['overall_score'] is not None) == (data['status'] == 'computed')
            else:
                result['error'] = data.get('detail')
            item['results'].append(result)
        report['files'].append(item)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f'{index}/{len(paths)}: ' + ', '.join(f"{r["model"]}={r.get("status", r["http_status"])}" for r in item['results']), flush=True)
report['summary'] = dict(Counter(f"{r['model']}:HTTP{r['http_status']}:{r.get('status', '')}" for f in report['files'] for r in f['results']))
args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
print(f'Report: {args.output}')
