import unittest

from experience_summary import extract_career_summary
from train_total_experience import read_amount


def summary(text):
    return extract_career_summary([{'location': 'page:1', 'text': text}])


class ExperienceSummaryTests(unittest.TestCase):
    def test_over_in_description_is_not_a_lower_bound(self):
        self.assertEqual(read_amount('2.75 years of experience over multiple assignments.'), 2.75)
        self.assertIsNone(read_amount('Over 2.75 years of experience.'))
        self.assertIsNone(read_amount('Total Experience: 3+ years.'))
        self.assertIsNone(read_amount('Total Experience: 2–4 years.'))

    def test_scope_is_scoped_and_page_is_preserved(self):
        result = summary('Work Experience\nI have 2.75 years of experience working in the finance industry.')
        self.assertEqual(result['years'], 2.75)
        self.assertEqual(result['evidence'][0]['scope'], 'career_summary')
        self.assertEqual(result['evidence'][0]['location'], 'page:1')

    def test_duration_first_can_wrap_across_lines(self):
        result = summary("Professional Summary:\nFor 18 months, I've built software\n"
                         'products for clients. I am now seeking another role.')
        self.assertEqual(result['years'], 1.5)

    def test_claims_without_career_scope_are_ignored(self):
        for text in (
            "Skills\nFor 18 months I've built software products for clients.",
            'Summary\nI have 4 years of experience using Python.',
            "Summary\nFor 18 months I've built software products in personal projects.",
            "Summary\nFor 18 months I've built software products within one company.",
            'Summary\nI have over 2.75 years of experience working in the finance industry.',
            'Summary\nI need 2 years of experience in the finance industry.',
        ):
            with self.subTest(text=text):
                self.assertEqual(summary(text)['status'], 'unknown')

    def test_multiple_career_summary_values_require_review(self):
        result = summary('Summary\nI have 5 years of experience working in the banking industry.\n'
                         'Work Experience\nI have 7 years of experience working in the telecom industry.')
        self.assertEqual(result['status'], 'conflicting')
        self.assertIsNone(result['years'])


if __name__ == '__main__':
    unittest.main()
