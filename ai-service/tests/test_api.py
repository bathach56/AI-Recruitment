import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from fastapi.testclient import TestClient

LAB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LAB))
from api import create_app, sbert_model_path


class ModelPathTests(unittest.TestCase):
    def test_sbert_path_priority(self):
        with TemporaryDirectory() as tmp, patch('api.LAB', Path(tmp)), patch.dict(
                'os.environ', RECRUITMENT_SBERT_MODEL=''):
            cache = Path(tmp) / '.cache'
            self.assertEqual(sbert_model_path(), cache / 'sbert')
            tuned = cache / 'sbert-resume-fit-v2'
            tuned.mkdir(parents=True)
            self.assertEqual(sbert_model_path(), tuned)
            with patch.dict('os.environ', RECRUITMENT_SBERT_MODEL=str(cache / 'sbert')):
                self.assertEqual(sbert_model_path(), cache / 'sbert')


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(create_app())
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def payload(self, model='Hybrid'):
        return dict(cv_text='Python\nTotal experience: 5 years', job_description='Python developer',
                    required_skills=['Python'], job_experience_years_required=3, model_type=model)

    def test_real_models(self):
        self.assertEqual(self.client.get('/health').status_code, 200)
        for model in ('TF-IDF', 'Sentence-BERT', 'Hybrid'):
            response = self.client.post('/api/ai/match', json=self.payload(model))
            self.assertEqual(response.status_code, 200, response.text)
            result = response.json()
            self.assertEqual(result['model_used'], model)
            self.assertTrue(0 <= result['overall_score'] <= 100)

    def test_missing_experience_and_untrusted_fields(self):
        p = self.payload()
        p.update(cv_text='Python', cv_experience_years=99, cv_skills=['Docker'])
        r = self.client.post('/api/ai/match', json=p).json()
        self.assertIsNone(r['overall_score'])
        self.assertEqual(r['status'], 'incomplete')

    def test_hybrid_automatically_scores_explicit_experience_even_when_zero(self):
        for years in (0, 2, 5):
            with self.subTest(years=years):
                request = dict(self.payload(), cv_text=f'Python\nTotal experience: {years} years')
                response = self.client.post('/api/ai/match', json=request)
                self.assertEqual(response.status_code, 200)
                result = response.json()
                self.assertEqual(result['status'], 'computed')
                self.assertEqual(result['explanation']['experience']['candidate_years'], years)
                self.assertAlmostEqual(result['breakdown']['experience_score'], 100 * min(years / 3, 1))
                self.assertIsNotNone(result['overall_score'])

    def test_explicit_experience_does_not_supply_missing_jd_requirements(self):
        for fields, expected_missing in (
            ({'job_experience_years_required': None}, 'experience'),
            ({'required_skills': []}, 'skills'),
        ):
            with self.subTest(missing=expected_missing):
                response = self.client.post('/api/ai/match', json=dict(self.payload(), **fields))
                self.assertEqual(response.status_code, 200)
                result = response.json()
                self.assertEqual(result['status'], 'incomplete')
                self.assertEqual(result['explanation']['experience']['candidate_years'], 5)
                self.assertEqual(result['explanation']['missing_components'], [expected_missing])
                self.assertIsNone(result['overall_score'])

    def test_validation_and_benchmark(self):
        for changes in ({'cv_text': ''}, {'model_type': 'fake'}, {'job_description': ' '},
                        {'weights': dict(semantic_weight=0, skill_weight=0, experience_weight=0)}):
            self.assertEqual(self.client.post('/api/ai/match', json=dict(self.payload(), **changes)).status_code, 422)
        self.assertEqual(self.client.post('/api/ai/benchmark').status_code, 409)

    def test_docx_upload_and_invalid_file(self):
        path = LAB.parent / 'data/sample_cvs/CV_NguyenVanAn_Senior_DotNet.docx'
        response = self.client.post('/api/ai/match-file', files={'file': (path.name, path.read_bytes())},
                                    data={'request_json': json.dumps(self.payload())})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['explanation']['experience']['candidate_years'], 5.5)
        self.assertEqual(self.client.post('/api/ai/parse-cv', files={'file': ('bad.docx', b'broken')}).status_code, 422)
        self.assertEqual(self.client.post('/api/ai/parse-cv', files={'file': ('bad.exe', b'x')}).status_code, 415)

    def test_model_failure_has_no_fallback(self):
        def fail():
            raise RuntimeError('Unavailable model')
        with TestClient(create_app(fail)) as client:
            self.assertEqual(client.get('/health').status_code, 503)
            response = client.post('/api/ai/match', json=self.payload())
            self.assertEqual(response.status_code, 503)
            self.assertNotIn('overall_score', response.json())


if __name__ == '__main__':
    unittest.main()
