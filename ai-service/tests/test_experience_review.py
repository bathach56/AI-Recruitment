import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core.experience_review import find_experience_passages
from core.structured_matching import extract_experience


class ExperienceReviewTests(unittest.TestCase):
    def test_work_period_preserves_original_passage_page_and_ocr(self):
        segments = [
            {'location': 'page:1', 'text': 'HỌC VẤN\n2016 – 2020\nDỰ ÁN\n2020 – 2021'},
            {'location': 'page:2', 'extraction': 'ocr',
             'text': 'KINH NGHIỆM LÀM VIỆC\nLập trình viên\n01/2021 –\n06/2023\nCHỨNG CHỈ\n2024 – 2025'},
        ]
        self.assertEqual(find_experience_passages(segments), [{
            'kind': 'work_period', 'text': 'Lập trình viên\n01/2021 –\n06/2023',
            'location': 'page:2', 'extraction': 'ocr',
        }])
        self.assertIsNone(extract_experience(segments)['scopes']['total']['years'])

    def test_written_duration_and_explicit_fields_are_distinguished(self):
        segments = [{'location': 'line:1', 'text': 'Hơn 3 năm làm backend\nKinh nghiệm liên quan: 2 năm'}]
        self.assertEqual([r['kind'] for r in find_experience_passages(segments)], ['duration', 'explicit'])
        self.assertIsNone(extract_experience(segments)['scopes']['total']['years'])

    def test_dates_without_context_are_marked_for_review(self):
        segments = [{'location': 'page:1', 'text': '2018 - 2020\nHỌC VẤN\n2021 - 2024'}]
        passages = find_experience_passages(segments)
        self.assertEqual([row['kind'] for row in passages], ['date_needs_review'])
        self.assertEqual(passages[0]['text'], '2018 - 2020')

    def test_work_section_without_dates_still_exposes_text(self):
        segments = [{'location': 'body/block:2', 'text': 'Work experience\nBackend Developer\nEducation\nUniversity'}]
        self.assertEqual(find_experience_passages(segments), [{
            'kind': 'work_section', 'text': 'Work experience\nBackend Developer',
            'location': 'body/block:2', 'extraction': None,
        }])

    def test_new_page_project_header_stops_work_period_classification(self):
        segments = [
            {'location': 'page:1', 'text': 'WORK EXPERIENCE\nBackend Developer\n2020 - 2023'},
            {'location': 'page:2', 'text': 'PROJECTS AND PUBLICATIONS\nAcademic project\n2024 - 2025'},
        ]
        self.assertEqual([r['location'] for r in find_experience_passages(segments)], ['page:1'])

    def test_wrapped_total_experience_is_shown_once(self):
        segments = [{'location': 'page:1', 'text': 'Work experience\nTotal Experience:\n18 months'}]
        result = find_experience_passages(segments)
        self.assertEqual([(r['kind'], r['text']) for r in result], [('explicit', 'Total Experience:\n18 months')])


    def test_scoped_skill_duration_keeps_page_and_does_not_replace_total(self):
        text = '- jQuery          - 3 years of professional experience\nTotal Experience: 6.2 years'
        segments = [{'location': 'page:2', 'text': text, 'extraction': 'native'}]
        passages = find_experience_passages(segments)
        self.assertEqual([(r['kind'], r['location']) for r in passages],
                         [('explicit', 'page:2'), ('scoped_duration', 'page:2')])
        self.assertEqual(passages[1]['text'], text.splitlines()[0])
        self.assertEqual(extract_experience(segments)['scopes']['total']['years'], 6.2)


if __name__ == '__main__':
    unittest.main()
