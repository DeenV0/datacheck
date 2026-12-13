import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from profile_data import clean, describe, load, profile


class ProfileTests(unittest.TestCase):
    def test_stats(self):
        col=describe(['0','5','7','7','100',''])
        self.assertEqual((col['median'],col['outliers'],col['missing']),(7,2,1))

    def test_types(self):
        cases={'001':'text','true':'boolean','':'empty','2026-02-28':'date','2026-02-30':'text','-3.5':'number'}
        for value,kind in cases.items():
            self.assertEqual(describe([value])['type'],kind)

    def test_clean(self):
        rows=[[' 1 '],['1'],[''],['3']]
        self.assertEqual(list(clean(rows,'drop')),[['1'],['3']])
        self.assertEqual(rows[0],[' 1 '])

    def test_json(self):
        with TemporaryDirectory() as tmp:
            path=Path(tmp)/'test.json'
            path.write_text('[{"id":0},{"id":0},{"v":true}]')
            report=profile(*load(path))
            self.assertEqual(report['duplicates'],1)
            self.assertEqual(report['missing'],3)

    def test_sample(self):
        self.assertEqual(profile(*load(Path('sample.csv')))['score'],75)

    def test_fill(self):
        self.assertEqual(list(clean([['1'],['3'],['']],'median'))[-1],['2'])
