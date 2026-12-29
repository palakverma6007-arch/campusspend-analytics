import unittest
from decimal import Decimal
from analyze import analyze,summarize
class AnalyticsTest(unittest.TestCase):
    def test_sample(self):
        totals,days,count=analyze("sample_expenses.csv")
        self.assertEqual(count,9);self.assertEqual(totals["Food"],Decimal(280));self.assertEqual(sum(totals.values()),Decimal(820))
    def test_budget(self):
        q=summarize("sample_expenses.csv",1000);self.assertEqual(q["remaining"],Decimal(180));self.assertEqual(q["months"]["2026-12"],Decimal(820))
if __name__=="__main__":unittest.main()
