import unittest
from decimal import Decimal
from analyze import analyze
class AnalyticsTest(unittest.TestCase):
    def test_sample(self):
        totals,days,count=analyze("sample_expenses.csv")
        self.assertEqual(count,9);self.assertEqual(totals["Food"],Decimal(280));self.assertEqual(sum(totals.values()),Decimal(820))
if __name__=="__main__":unittest.main()
