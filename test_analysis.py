import unittest
from io import StringIO
from analyze import analyze


class Audit(unittest.TestCase):
    def test_missing(self):
        self.assertEqual(analyze(StringIO("a,b\n0, "))["missing"], {"a":0,"b":1})

    def test_duplicates(self):
        self.assertEqual(analyze(StringIO('x,y\n"a,b",c\n"a,b",c'))["duplicate_records"], [3])

    def test_invalid(self):
        for data in ("", "a,b", "a,a\n1,2", "a,b\n1"):
            with self.assertRaises(ValueError):
                analyze(StringIO(data))

    def test_unicode(self):
        self.assertEqual(analyze(StringIO("tên\nĐiền"))["rows"], 1)
