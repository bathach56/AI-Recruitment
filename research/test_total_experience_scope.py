import unittest

from continue_total_experience import eligible_amount


class TotalExperienceScopeTests(unittest.TestCase):
    def test_labelled_scoped_durations_are_not_accepted_as_totals(self):
        for text in (
            '- jQuery          - 3 years of professional experience',
            'Skills\n- jQuery          - 3 years of professional experience',
            'C# | 4 years',
            'React.js  2.5 years of experience',
            'PostgreSQL-18 months',
            'Kỹ năng Excel: 6 tháng',
            'Overall jQuery experience: 3 years',
            'Total Experience: 3 years with jQuery',
            'Total Experience: 3 years of professional experience in Python',
            '3 years of experience working in jQuery',
            '3 năm kinh nghiệm sử dụng jQuery',
        ):
            with self.subTest(text=text):
                self.assertIsNone(eligible_amount(text, 3))

    def test_explicit_totals_remain_eligible(self):
        for text, expected in (
            ('Total Experience: 6.2 years', 6.2),
            ('Total Work Experience:\n18 months', 1.5),
            ('Total Experience (Years): 2.5', 2.5),
            ('Length of my complete working career: 7 years.', 7),
            ('Entire employment experience (years): 7 years.', 7),
            ('Tổng nghề nghiệp tính theo thời gian làm thực tế: 18 tháng.', 1.5),
            ('All employment spells amount to 18 months in total.', 1.5),
        ):
            with self.subTest(text=text):
                self.assertEqual(eligible_amount(text, 3), expected)
