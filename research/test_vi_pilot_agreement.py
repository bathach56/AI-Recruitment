import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from vi_pilot_agreement import csv_out, human_labels, index


class ReviewTests(unittest.TestCase):
    def test_blank_or_duplicate_reviewers_and_unresolved_decisions(self):
        for a, b, reason, ok in [('A', 'B', 'evidence', True), ('A', 'a', 'evidence', False),
                                 ('ai_draft', 'B', 'evidence', False), ('', 'B', 'evidence', False),
                                 ('A', 'B', '', False)]:
            with self.subTest(a=a, b=b, reason=reason), TemporaryDirectory() as tmp:
                root = Path(tmp)
                for role, name in [('a',a),('b',b)]:
                    csv_out(root / f'reviewer_{role}.csv', [dict(pair_id='demo', reviewer_id=name,
                            label='uncertain', domain_evidence='x', skill_evidence='y',
                            experience_evidence='z', notes='demo')])
                csv_out(root / 'adjudication.csv', [dict(pair_id='demo', final_label='uncertain',
                                                       rationale=reason, adjudicator_id='C')])
                if ok:
                    self.assertEqual(human_labels(root, ['demo']), {'demo': 'uncertain'})
                else:
                    with self.assertRaises(ValueError):
                        human_labels(root, ['demo'])

    def test_duplicate_or_missing_pair(self):
        with TemporaryDirectory() as tmp:
            file = Path(tmp) / 'review.csv'
            csv_out(file,[{'pair_id':'A'}, {'pair_id':'A'}])
            for ids in [['A'],['A','B']]:
                with self.assertRaises(ValueError):
                    index(file, ids)


if __name__ == '__main__':
    unittest.main()
