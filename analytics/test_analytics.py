"""Unit tests for the Expense Tracker analytics engine and seed builder."""

from datetime import date
from decimal import Decimal
from pathlib import Path
import sys
import unittest

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from analytics.seed_data import build_synthetic_expenses
from backend.app.analytics import compute_insights


class TestAnalyticsEngine(unittest.TestCase):
    def setUp(self):
        self.ref_date = date(2026, 12, 12)

    def test_01_empty_expense_list(self):
        result = compute_insights([], reference_date=self.ref_date)
        self.assertEqual(result["daily_average"], 0.0)
        self.assertEqual(result["projected_30_day"], 0.0)
        self.assertEqual(result["category_shares"], [])
        self.assertEqual(result["anomalies"], [])
        self.assertEqual(result["data_quality"]["total_records"], 0)
        self.assertFalse(result["forecast"]["sufficient_data"])

    def test_02_single_transaction(self):
        expenses = [
            {
                "id": 1,
                "title": "Coffee",
                "amount": Decimal("50.00"),
                "category": "Food",
                "expense_date": date(2026, 12, 12),
            }
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertEqual(result["daily_average"], 50.0)
        self.assertEqual(result["projected_30_day"], 1500.0)
        self.assertEqual(result["summary"]["transaction_count"], 1)
        self.assertEqual(result["anomalies"], [])
        self.assertEqual(result["highest_expenses"]["today"]["id"], 1)

    def test_03_multiple_transactions_same_day(self):
        expenses = [
            {"id": 1, "title": "Breakfast", "amount": 100, "category": "Food", "expense_date": "2026-12-10"},
            {"id": 2, "title": "Bus", "amount": 40, "category": "Transport", "expense_date": "2026-12-10"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertEqual(result["daily_analysis"]["active_days_count"], 1)
        self.assertEqual(result["daily_average"], 140.0)

    def test_04_multiple_active_days_and_categories(self):
        expenses = [
            {"id": 1, "title": "Lunch", "amount": 200, "category": "food", "expense_date": "2026-12-10"},
            {"id": 2, "title": "Taxi", "amount": 100, "category": "Transport", "expense_date": "2026-12-11"},
            {"id": 3, "title": "Power", "amount": 300, "category": "Bills", "expense_date": "2026-12-12"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertEqual(result["daily_analysis"]["active_days_count"], 3)
        self.assertEqual(result["daily_average"], 200.0)
        pct_sum = sum(c["percentage"] for c in result["category_shares"])
        self.assertAlmostEqual(pct_sum, 100.0, places=1)
        self.assertEqual(result["category_shares"][0]["category"], "Bills")

    def test_05_zero_value_transactions(self):
        expenses = [
            {"id": 1, "title": "Free Promo", "amount": 0, "category": "Food", "expense_date": "2026-12-10"},
            {"id": 2, "title": "Voucher", "amount": 0.0, "category": "Shopping", "expense_date": "2026-12-11"},
            {"id": 3, "title": "Sample", "amount": "0", "category": "Other", "expense_date": "2026-12-12"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertEqual(result["summary"]["total_expenses"], 0.0)
        self.assertEqual(result["data_quality"]["valid_records"], 3)
        self.assertEqual(result["anomalies"], [])
        for share in result["category_shares"]:
            self.assertEqual(share["percentage"], 0.0)

    def test_06_invalid_amounts_dates_missing_fields_and_duplicates(self):
        expenses = [
            {"id": 1, "title": "Valid", "amount": 100, "category": "Food", "expense_date": "2026-12-10"},
            {"id": 1, "title": "Duplicate ID", "amount": 100, "category": "Food", "expense_date": "2026-12-10"},
            {"id": 2, "title": "Negative", "amount": -50, "category": "Food", "expense_date": "2026-12-10"},
            {"id": 3, "title": "Bad Amount", "amount": "abc", "category": "Food", "expense_date": "2026-12-10"},
            {"id": 4, "title": "Bad Date", "amount": 50, "category": "Food", "expense_date": "not-a-date"},
            {"id": None, "title": "Missing ID", "amount": 50, "category": "Food", "expense_date": "2026-12-10"},
            {"id": 5, "title": "   ", "amount": 50, "category": "Food", "expense_date": "2026-12-10"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        dq = result["data_quality"]
        self.assertEqual(dq["total_records"], 7)
        self.assertEqual(dq["valid_records"], 1)
        self.assertEqual(dq["duplicate_records"], 1)
        self.assertEqual(dq["invalid_records"], 5)
        self.assertEqual(dq["excluded_records"], 6)

    def test_07_identical_amounts_no_anomalies(self):
        expenses = [
            {"id": 1, "title": "A", "amount": 100, "category": "Food", "expense_date": "2026-12-01"},
            {"id": 2, "title": "B", "amount": 100, "category": "Food", "expense_date": "2026-12-02"},
            {"id": 3, "title": "C", "amount": 100, "category": "Food", "expense_date": "2026-12-03"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertEqual(result["anomalies"], [])

    def test_08_extremely_high_expense_anomaly(self):
        expenses = [
            {"id": 1, "title": "Coffee", "amount": 50, "category": "Food", "expense_date": "2026-12-01"},
            {"id": 2, "title": "Lunch", "amount": 120, "category": "Food", "expense_date": "2026-12-02"},
            {"id": 3, "title": "Bus", "amount": 30, "category": "Transport", "expense_date": "2026-12-03"},
            {"id": 4, "title": "Groceries", "amount": 200, "category": "Food", "expense_date": "2026-12-04"},
            {"id": 5, "title": "Laptop Repair", "amount": 5000, "category": "Other", "expense_date": "2026-12-05"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertEqual(len(result["anomalies"]), 1)
        self.assertEqual(result["anomalies"][0]["id"], 5)
        self.assertNotIn("fraud", result["anomalies"][0]["explanation"].lower())

    def test_09_month_and_year_boundaries_and_no_today_expense(self):
        expenses = [
            {"id": 1, "title": "Dec Rent", "amount": 1000, "category": "Bills", "expense_date": "2025-12-31"},
            {"id": 2, "title": "Jan Food", "amount": 500, "category": "Food", "expense_date": "2026-01-01"},
            {"id": 3, "title": "Nov Bus", "amount": 200, "category": "Transport", "expense_date": "2026-11-15"},
            {"id": 4, "title": "Dec Lunch", "amount": 300, "category": "Food", "expense_date": "2026-12-05"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertIsNone(result["daily_analysis"]["highest_expense_today"])
        self.assertIsNone(result["highest_expenses"]["today"])
        self.assertEqual(result["monthly_analysis"]["current_month_total"], 300.0)
        self.assertEqual(result["monthly_analysis"]["previous_month_total"], 200.0)
        self.assertEqual(result["monthly_analysis"]["month_over_month_pct"], 50.0)
        # Next month after Dec 2026 is Jan 2027 (31 days)
        self.assertEqual(
            result["forecast"]["next_month_forecast"],
            round(result["daily_average"] * 31, 2),
        )

    def test_10_forecast_insufficient_data(self):
        expenses = [
            {"id": 1, "title": "A", "amount": 100, "category": "Food", "expense_date": "2026-12-10"},
            {"id": 2, "title": "B", "amount": 200, "category": "Food", "expense_date": "2026-12-11"},
        ]
        result = compute_insights(expenses, reference_date=self.ref_date)
        self.assertFalse(result["forecast"]["sufficient_data"])
        self.assertEqual(
            result["forecast"]["status_message"],
            "Insufficient historical data for a reliable forecast.",
        )
        self.assertIsNone(result["forecast"]["next_3_months_forecast"])

    def test_11_synthetic_seed_builder_and_analytics(self):
        synthetic = build_synthetic_expenses(reference_date=self.ref_date)
        self.assertEqual(len(synthetic), 30)
        with_ids = [{**item, "id": idx + 1} for idx, item in enumerate(synthetic)]
        result = compute_insights(with_ids, reference_date=self.ref_date)
        self.assertEqual(result["data_quality"]["valid_records"], 30)
        self.assertGreaterEqual(len(result["anomalies"]), 1)
        self.assertTrue(result["forecast"]["sufficient_data"])


if __name__ == "__main__":
    unittest.main()
