import sys
import unittest
from pathlib import Path

LAB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LAB))
from core.structured_matching import extract_experience, experience_match, match_skills
from core.text_features import SkillEvidence


def segments(*texts):
    return [{'text': text, 'location': f'test:{i}'} for i, text in enumerate(texts)]


class StructuredTests(unittest.TestCase):
    def test_months_and_standalone_experience_keep_offsets(self):
        for text, expected in [('Total experience: 18 months', 1.5), ('18 tháng kinh nghiệm', 1.5),
                               ('2 years of experience', 2), ('2 năm kinh nghiệm làm việc', 2)]:
            source = segments('PROFILE\n' + text + '\nSKILLS')
            result = extract_experience(source)
            self.assertEqual(result['scopes']['total']['years'], expected)
            e = result['evidence'][0]
            self.assertEqual(source[0]['text'][e['start']:e['end']], e['matched_text'])

    def test_projects_internships_and_dates_are_not_total_employment(self):
        for text in ('Project: 2 years of experience', '2 years of internship experience',
                     'University projects 2021-2025', 'Worked 2021-2025', 'Over 2 years of experience',
                     '2 years of experience in university projects'):
            self.assertIsNone(extract_experience(segments(text))['scopes']['total']['years'])

    @classmethod
    def setUpClass(cls):
        cls.extractor = SkillEvidence(LAB.parent / 'data/skills_taxonomy.json')

    def test_dedup_and_weighted_coverage(self):
        result = match_skills(self.extractor, segments('Python'), ['Python', 'python'], ['Python', 'Docker'])
        self.assertEqual(len(result['requirements']), 2)
        self.assertEqual(result['score'], 60)

    def test_unknown_requirement_not_dropped(self):
        result = match_skills(self.extractor, segments('Python'), ['Python', 'UnknownTool'], [])
        self.assertEqual(result['score'], 50)
        self.assertEqual(result['requirements'][1]['status'], 'needs_review')

    def test_requirement_aliases_use_existing_taxonomy_without_dropping_unknowns(self):
        result = match_skills(self.extractor, segments('RESTful API'), ['REST API', 'RESTful API'], [])
        self.assertEqual(len(result['requirements']), 1)
        self.assertEqual(result['score'], 100)
        alias = match_skills(self.extractor, segments('REST API'), ['REST API'], [])
        self.assertEqual(alias['requirements'][0]['status'], 'needs_review')
        unknown = match_skills(self.extractor, segments('UnknownTool'), ['UnknownTool'], [])
        self.assertEqual(unknown['requirements'][0]['status'], 'needs_review')

    def test_vietnamese_total_sentence_and_scope(self):
        text = 'Hồ sơ\nTổng kinh nghiệm: 2,5 năm. Giai đoạn 2021–2023: làm dự án.'
        result = extract_experience(segments(text))
        self.assertEqual(result['scopes']['total']['years'], 2.5)
        e = result['evidence'][0]
        self.assertEqual(text[e['start']:e['end']], 'Tổng kinh nghiệm: 2,5 năm.')
        self.assertEqual(extract_experience(segments('Số năm kinh nghiệm: 18 tháng. Đã làm việc.'))
                         ['scopes']['total']['years'], 1.5)
        for line in ['Tổng kinh nghiệm: 2 năm với Python. Làm dự án.',
                     'Tổng kinh nghiệm: 2 năm. Tổng kinh nghiệm: 3 năm.',
                     'Chưa có 2 năm. Học thêm.', 'Tổng kinh nghiệm: 2-3 năm. Phát triển API.']:
            self.assertIsNone(extract_experience(segments(line))['scopes']['total']['years'])

    def test_vietnamese_skill_coverage(self):
        skills = ['Figma', 'wireframe', 'Google Ads', 'Excel', 'Thiết kế cơ sở dữ liệu', 'HTML', 'CSS']
        self.assertEqual(match_skills(self.extractor, segments(', '.join(skills)), skills, [])['score'], 100)
        for text, skill in [('Chưa dùng Figma', 'Figma'), ('SQL Server', 'SQL'),
                            ('MySQL', 'SQL'), ('Đang học Power BI', 'Power BI')]:
            self.assertEqual(match_skills(self.extractor, segments(text), [skill], [])['score'], 0)

    def test_negation_and_conflict_not_positive(self):
        for texts in [('Chưa biết Docker',), ('Docker', 'Chưa biết Docker')]:
            result = match_skills(self.extractor, segments(*texts), ['Docker'], [])
            self.assertEqual(result['score'], 0)
            self.assertEqual(result['requirements'][0]['status'], 'needs_review')

    def test_no_requirements_and_invalid_weights(self):
        self.assertIsNone(match_skills(self.extractor, [], [], [])['score'])
        for weight in (0, -1, float('nan'), float('inf'), True):
            with self.assertRaises(ValueError):
                match_skills(self.extractor, [], [], [], required_weight=weight)

    def test_explicit_years_not_added_and_offsets(self):
        source = segments('Số năm kinh nghiệm: 5,5 năm', 'Tổng kinh nghiệm: 5.5 năm', 'Kinh nghiệm liên quan: 4 năm')
        result = extract_experience(source)
        self.assertEqual(result['scopes']['total']['years'], 5.5)
        self.assertEqual(result['scopes']['relevant']['years'], 4)
        for e in result['evidence']:
            self.assertEqual(source[e['segment_index']]['text'][e['start']:e['end']], e['matched_text'])
        self.assertEqual(experience_match(result, 4.5)['score'], 100)

    def test_unsupported_narrative_is_unknown(self):
        for text in ('5 years Python, 3 years Docker', 'Total experience: 3-5 years', 'Total experience: -2 years', 'Chưa có 5 năm kinh nghiệm'):
            self.assertIsNone(experience_match(extract_experience(segments(text)), 4)['score'])

    def test_total_experience_english_fields_and_wrapped_pdf_line(self):
        for text, expected in (
            ('Total Experience: 2 years', 2),
            ('TOTAL EXPERIENCE - 18 months', 1.5),
            ('Total Work Experience 3.5 yrs', 3.5),
            ('Total Professional Experience (Years): 2,5', 2.5),
            ('Total Experience (Years):\n2,5', 2.5),
            ('Total Experience:\n2 years\nSkills', 2),
            ('Total Experience:\n2 years of experience', 2),
        ):
            with self.subTest(text=text):
                result = extract_experience(segments(text))
                self.assertEqual(result['scopes']['total']['years'], expected)
                self.assertEqual(len(result['evidence']), 1)
                evidence = result['evidence'][0]
                self.assertEqual(text[evidence['start']:evidence['end']], evidence['matched_text'])
        for text in ('Total Experience 2', 'Total Experience -2 years', 'Total Experience: 2–4 years',
                     'Total Experience:\nBuilt APIs for 2 years'):
            self.assertIsNone(extract_experience(segments(text))['scopes']['total']['years'])

    def test_standalone_field_inside_pdf_page_preserves_source_offsets(self):
        source = segments('WORK EXPERIENCE\nTotal\u00a0experience: 5 years.\nBuilt SQL services from 2021 to 2026.')
        result = extract_experience(source)
        self.assertEqual(result['scopes']['total']['years'], 5)
        evidence = result['evidence'][0]
        self.assertEqual(source[0]['text'][evidence['start']:evidence['end']], evidence['matched_text'])
        self.assertIsNone(experience_match(extract_experience(segments('Total experience: 5 years. Built SQL services.')), 3)['score'])

    def test_conflicting_experience(self):
        for source in (segments('Total experience: 2 years', 'Total experience: 5 years'),
                       segments('Total experience: 2 years', 'Relevant experience: 5 years')):
            result = extract_experience(source)
            self.assertEqual(result['scopes']['total']['status'], 'conflicting')
            self.assertIsNone(experience_match(result, 4)['score'])

    def test_zero_unknown_and_requirement_validation(self):
        result = extract_experience(segments('Total experience: 0 years'))
        self.assertEqual(experience_match(result, 4)['score'], 0)
        self.assertIsNone(experience_match(result, 0)['score'])
        self.assertIsNone(experience_match(extract_experience([]), 4)['score'])
        for required in (-1, float('nan'), '4', True):
            with self.assertRaises(ValueError):
                experience_match(result, required)


if __name__ == '__main__':
    unittest.main()
