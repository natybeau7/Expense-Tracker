"""Pure Python Data Analytics & Financial Intelligence engine for Expense Tracker.

Uses only Python standard libraries (collections, statistics, datetime, math, json,
decimal) to clean, validate, and analyze expense records retrieved from PostgreSQL
or sample datasets.
"""

from collections import defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
import math
from statistics import mean, pstdev


_KNOWN_CATEGORIES = {
    "food": "Food",
    "transport": "Transport",
    "bills": "Bills",
    "shopping": "Shopping",
    "entertainment": "Entertainment",
    "other": "Other",
    "groceries": "Groceries",
    "utilities": "Utilities",
    "health": "Health",
    "healthcare": "Healthcare",
    "housing": "Housing",
    "education": "Education",
}


def _extract_field(record, field_name, default=None):
    """Read a field safely from either a dictionary or an ORM/Pydantic object."""
    if isinstance(record, dict):
        return record.get(field_name, default)
    return getattr(record, field_name, default)


def _parse_date(value):
    """Parse a date or ISO-8601 date/datetime string into a datetime.date object."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        try:
            return date.fromisoformat(text[:10])
        except ValueError:
            return None
    return None


def _parse_amount(value):
    """Convert a numeric or string amount to a finite float, or return None if invalid."""
    if value is None or isinstance(value, bool):
        return None
    try:
        if isinstance(value, Decimal):
            if not value.is_finite():
                return None
            return float(value)
        num = float(value)
        if not math.isfinite(num):
            return None
        return num
    except (ValueError, TypeError, InvalidOperation):
        return None


def normalize_category(category):
    """Normalize category text (strip whitespace and standardize common casing)."""
    if not isinstance(category, str):
        return ""
    cleaned = " ".join(category.strip().split())
    if not cleaned:
        return ""
    lower = cleaned.lower()
    if lower in _KNOWN_CATEGORIES:
        return _KNOWN_CATEGORIES[lower]
    return cleaned[:100]


def validate_expense(expense):
    """Validate and normalize a single expense record without mutating the source.

    Returns (normalized_record, error_reason). If valid, error_reason is None.
    """
    raw_id = _extract_field(expense, "id")
    if raw_id is None or (isinstance(raw_id, str) and not raw_id.strip()):
        return None, "Missing expense ID"

    raw_title = _extract_field(expense, "title")
    if not isinstance(raw_title, str) or not raw_title.strip():
        return None, "Missing or blank title"

    raw_amount = _extract_field(expense, "amount")
    if raw_amount is None:
        return None, "Missing amount"
    parsed_amount = _parse_amount(raw_amount)
    if parsed_amount is None:
        return None, "Non-numeric or invalid amount"
    if parsed_amount < 0:
        return None, "Negative expense amount"

    raw_category = _extract_field(expense, "category")
    normalized_category = normalize_category(raw_category)
    if not normalized_category:
        return None, "Missing or blank category"

    raw_date = _extract_field(expense, "expense_date")
    parsed_date = _parse_date(raw_date)
    if parsed_date is None:
        return None, "Invalid or missing expense_date"

    raw_description = _extract_field(expense, "description", "")
    description = raw_description.strip() if isinstance(raw_description, str) else ""

    normalized = {
        "id": raw_id,
        "title": raw_title.strip(),
        "amount": round(parsed_amount, 2),
        "category": normalized_category,
        "expense_date": parsed_date,
        "description": description,
    }
    return normalized, None


def clean_expenses(expenses):
    """Clean and validate an iterable of expenses in memory.

    - Preserves zero-value transactions as valid.
    - Detects duplicate records strictly by expense ID (never assumes identical
      amount + date means duplicate).
    - Never mutates input records.
    """
    expense_list = list(expenses) if expenses is not None else []
    cleaned = []
    seen_ids = set()
    invalid_records = 0
    duplicate_records = 0
    exclusion_reasons = []

    for index, raw_record in enumerate(expense_list):
        normalized, error = validate_expense(raw_record)
        if error is not None:
            invalid_records += 1
            exclusion_reasons.append(
                {
                    "index": index,
                    "id": _extract_field(raw_record, "id"),
                    "reason": error,
                }
            )
            continue

        record_id = normalized["id"]
        if record_id in seen_ids:
            duplicate_records += 1
            exclusion_reasons.append(
                {
                    "index": index,
                    "id": record_id,
                    "reason": f"Duplicate expense ID ({record_id})",
                }
            )
            continue

        seen_ids.add(record_id)
        cleaned.append(normalized)

    total_records = len(expense_list)
    valid_records = len(cleaned)
    excluded_records = total_records - valid_records

    data_quality = {
        "total_records": total_records,
        "valid_records": valid_records,
        "invalid_records": invalid_records,
        "duplicate_records": duplicate_records,
        "excluded_records": excluded_records,
        "exclusion_reasons": exclusion_reasons,
    }
    return cleaned, data_quality


def _days_in_month(year, month):
    """Return the exact number of calendar days in the given year and month."""
    if month == 12:
        next_month = date(year + 1, 1, 1)
    else:
        next_month = date(year, month + 1, 1)
    return (next_month - date(year, month, 1)).days


def _previous_month(year, month):
    """Return (year, month) for the calendar month immediately preceding the given one."""
    if month == 1:
        return year - 1, 12
    return year, month - 1


def _compute_trend(values):
    """Determine trend direction by comparing the second half mean to the first half."""
    if len(values) < 2:
        return "insufficient_data"
    mid = len(values) // 2
    first_half = values[:mid]
    second_half = values[mid:]
    if not first_half or not second_half:
        return "insufficient_data"
    first_avg = mean(first_half)
    second_avg = mean(second_half)
    if first_avg == 0:
        if second_avg > 0:
            return "increasing"
        return "stable"
    change_ratio = (second_avg - first_avg) / first_avg
    if change_ratio > 0.05:
        return "increasing"
    if change_ratio < -0.05:
        return "decreasing"
    return "stable"


def _serialize_expense(expense):
    """Return a JSON-ready dict representation of a cleaned expense."""
    return {
        "id": expense["id"],
        "title": expense["title"],
        "amount": round(expense["amount"], 2),
        "category": expense["category"],
        "expense_date": expense["expense_date"].isoformat(),
    }


def calculate_daily_average(expenses):
    """Calculate the mean total spending across unique active days."""
    if not expenses:
        return 0.0
    daily_totals = defaultdict(float)
    for item in expenses:
        daily_totals[item["expense_date"]] += item["amount"]
    if not daily_totals:
        return 0.0
    return round(mean(daily_totals.values()), 2)


def calculate_daily_analysis(expenses, reference_date=None):
    """Analyze spending by calendar day, including today's actual transactions."""
    ref_date = reference_date or date.today()
    if not expenses:
        return {
            "daily_totals": [],
            "average_daily_spending": 0.0,
            "highest_spending_day": None,
            "lowest_spending_active_day": None,
            "active_days_count": 0,
            "daily_trend": "insufficient_data",
            "highest_expense_today": None,
            "highest_category_today": None,
        }

    daily_map = defaultdict(lambda: {"total": 0.0, "count": 0})
    today_expenses = []
    today_category_totals = defaultdict(float)

    for item in expenses:
        d = item["expense_date"]
        daily_map[d]["total"] += item["amount"]
        daily_map[d]["count"] += 1
        if d == ref_date:
            today_expenses.append(item)
            today_category_totals[item["category"]] += item["amount"]

    sorted_dates = sorted(daily_map.keys())
    daily_totals = [
        {
            "date": d.isoformat(),
            "total": round(daily_map[d]["total"], 2),
            "count": daily_map[d]["count"],
        }
        for d in sorted_dates
    ]

    totals_only = [entry["total"] for entry in daily_totals]
    avg_daily = round(mean(totals_only), 2) if totals_only else 0.0
    highest_day = max(daily_totals, key=lambda x: x["total"]) if daily_totals else None
    lowest_day = min(daily_totals, key=lambda x: x["total"]) if daily_totals else None

    highest_today = (
        _serialize_expense(max(today_expenses, key=lambda x: x["amount"]))
        if today_expenses
        else None
    )
    highest_cat_today = (
        max(today_category_totals.items(), key=lambda x: x[1])[0]
        if today_category_totals
        else None
    )

    return {
        "daily_totals": daily_totals,
        "average_daily_spending": avg_daily,
        "highest_spending_day": highest_day,
        "lowest_spending_active_day": lowest_day,
        "active_days_count": len(daily_totals),
        "daily_trend": _compute_trend(totals_only),
        "highest_expense_today": highest_today,
        "highest_category_today": highest_cat_today,
    }


def calculate_weekly_summary(expenses, reference_date=None):
    """Analyze spending by ISO calendar week (Monday through Sunday)."""
    ref_date = reference_date or date.today()
    if not expenses:
        return {
            "weekly_totals": [],
            "average_weekly_spending": 0.0,
            "highest_spending_week": None,
            "lowest_spending_week": None,
            "current_week_total": 0.0,
            "previous_week_total": 0.0,
            "week_over_week_diff": 0.0,
            "week_over_week_pct": None,
            "week_over_week_direction": "insufficient_data",
        }

    weekly_map = defaultdict(
        lambda: {"total": 0.0, "count": 0, "categories": defaultdict(float)}
    )
    for item in expenses:
        iso_year, iso_week, _ = item["expense_date"].isocalendar()
        key = (iso_year, iso_week)
        weekly_map[key]["total"] += item["amount"]
        weekly_map[key]["count"] += 1
        weekly_map[key]["categories"][item["category"]] += item["amount"]

    sorted_keys = sorted(weekly_map.keys())
    weekly_totals = []
    prev_total = None

    for iso_year, iso_week in sorted_keys:
        bucket = weekly_map[(iso_year, iso_week)]
        week_start = date.fromisocalendar(iso_year, iso_week, 1)
        week_end = week_start + timedelta(days=6)
        total_val = round(bucket["total"], 2)

        change_pct = None
        if prev_total is not None and prev_total > 0:
            change_pct = round(((total_val - prev_total) / prev_total) * 100, 2)

        top_cat = (
            max(bucket["categories"].items(), key=lambda x: x[1])[0]
            if bucket["categories"]
            else None
        )
        cat_dist = {
            k: round(v, 2)
            for k, v in sorted(
                bucket["categories"].items(), key=lambda x: x[1], reverse=True
            )
        }
        weekly_totals.append(
            {
                "week": f"{iso_year}-W{iso_week:02d}",
                "week_start": week_start.isoformat(),
                "week_end": week_end.isoformat(),
                "total": total_val,
                "count": bucket["count"],
                "change_pct": change_pct,
                "top_category": top_cat,
                "categories": cat_dist,
            }
        )
        prev_total = total_val

    totals_only = [w["total"] for w in weekly_totals]
    avg_weekly = round(mean(totals_only), 2) if totals_only else 0.0
    highest_week = max(weekly_totals, key=lambda x: x["total"]) if weekly_totals else None
    lowest_week = min(weekly_totals, key=lambda x: x["total"]) if weekly_totals else None

    cur_iso = ref_date.isocalendar()
    cur_key = (cur_iso[0], cur_iso[1])
    prev_ref = ref_date - timedelta(days=7)
    prev_iso = prev_ref.isocalendar()
    prev_key = (prev_iso[0], prev_iso[1])

    cur_week_total = round(weekly_map[cur_key]["total"], 2) if cur_key in weekly_map else 0.0
    prev_week_total = round(weekly_map[prev_key]["total"], 2) if prev_key in weekly_map else 0.0
    wow_diff = round(cur_week_total - prev_week_total, 2)

    if prev_week_total > 0:
        wow_pct = round((wow_diff / prev_week_total) * 100, 2)
        if wow_diff > 0:
            wow_dir = "increased"
        elif wow_diff < 0:
            wow_dir = "decreased"
        else:
            wow_dir = "unchanged"
    else:
        wow_pct = None
        wow_dir = "insufficient_data" if cur_week_total == 0 else "increased"

    return {
        "weekly_totals": weekly_totals,
        "average_weekly_spending": avg_weekly,
        "highest_spending_week": highest_week,
        "lowest_spending_week": lowest_week,
        "current_week_total": cur_week_total,
        "previous_week_total": prev_week_total,
        "week_over_week_diff": wow_diff,
        "week_over_week_pct": wow_pct,
        "week_over_week_direction": wow_dir,
    }


def calculate_monthly_summary(expenses, reference_date=None):
    """Analyze spending by calendar month (only months with recorded transactions)."""
    ref_date = reference_date or date.today()
    if not expenses:
        return {
            "monthly_totals": [],
            "average_monthly_spending": 0.0,
            "highest_spending_month": None,
            "lowest_spending_month": None,
            "monthly_trend": "insufficient_data",
            "current_month_total": 0.0,
            "previous_month_total": 0.0,
            "month_over_month_diff": 0.0,
            "month_over_month_pct": None,
        }

    monthly_map = defaultdict(
        lambda: {"total": 0.0, "count": 0, "categories": defaultdict(float)}
    )
    for item in expenses:
        d = item["expense_date"]
        key = (d.year, d.month)
        monthly_map[key]["total"] += item["amount"]
        monthly_map[key]["count"] += 1
        monthly_map[key]["categories"][item["category"]] += item["amount"]

    sorted_keys = sorted(monthly_map.keys())
    monthly_totals = []

    for year, month in sorted_keys:
        bucket = monthly_map[(year, month)]
        top_cat = (
            max(bucket["categories"].items(), key=lambda x: x[1])[0]
            if bucket["categories"]
            else None
        )
        cat_dist = {
            k: round(v, 2)
            for k, v in sorted(
                bucket["categories"].items(), key=lambda x: x[1], reverse=True
            )
        }
        monthly_totals.append(
            {
                "month": f"{year:04d}-{month:02d}",
                "total": round(bucket["total"], 2),
                "count": bucket["count"],
                "top_category": top_cat,
                "categories": cat_dist,
            }
        )

    totals_only = [m["total"] for m in monthly_totals]
    avg_monthly = round(mean(totals_only), 2) if totals_only else 0.0
    highest_month = max(monthly_totals, key=lambda x: x["total"]) if monthly_totals else None
    lowest_month = min(monthly_totals, key=lambda x: x["total"]) if monthly_totals else None

    cur_key = (ref_date.year, ref_date.month)
    prev_key = _previous_month(ref_date.year, ref_date.month)

    cur_month_total = round(monthly_map[cur_key]["total"], 2) if cur_key in monthly_map else 0.0
    prev_month_total = round(monthly_map[prev_key]["total"], 2) if prev_key in monthly_map else 0.0
    mom_diff = round(cur_month_total - prev_month_total, 2)
    mom_pct = (
        round((mom_diff / prev_month_total) * 100, 2)
        if prev_month_total > 0
        else None
    )

    return {
        "monthly_totals": monthly_totals,
        "average_monthly_spending": avg_monthly,
        "highest_spending_month": highest_month,
        "lowest_spending_month": lowest_month,
        "monthly_trend": _compute_trend(totals_only),
        "current_month_total": cur_month_total,
        "previous_month_total": prev_month_total,
        "month_over_month_diff": mom_diff,
        "month_over_month_pct": mom_pct,
    }


def calculate_category_shares(expenses, reference_date=None):
    """Calculate per-category totals, counts, averages, percentages, and trends."""
    if not expenses:
        return []

    total_expenses = sum(item["amount"] for item in expenses)
    cat_buckets = defaultdict(list)
    for item in expenses:
        cat_buckets[item["category"]].append(item)

    shares = []
    for category, items in cat_buckets.items():
        cat_total = sum(x["amount"] for x in items)
        tx_count = len(items)
        avg_amount = round(cat_total / tx_count, 2) if tx_count > 0 else 0.0
        highest_amount = round(max(x["amount"] for x in items), 2)
        percentage = (
            round((cat_total / total_expenses) * 100, 2)
            if total_expenses > 0
            else 0.0
        )

        # Group by date inside the category to inspect spending trend over time.
        by_day = defaultdict(float)
        for x in items:
            by_day[x["expense_date"]] += x["amount"]
        ordered_day_totals = [by_day[d] for d in sorted(by_day.keys())]

        shares.append(
            {
                "category": category,
                "total": round(cat_total, 2),
                "transaction_count": tx_count,
                "average_amount": avg_amount,
                "percentage": percentage,
                "highest_amount": highest_amount,
                "trend": _compute_trend(ordered_day_totals),
            }
        )

    shares.sort(key=lambda x: x["total"], reverse=True)
    return shares


def find_highest_expense(expenses, reference_date=None):
    """Identify highest individual expenses overall, today, this week, this month, and by category."""
    ref_date = reference_date or date.today()
    if not expenses:
        return {
            "today": None,
            "this_week": None,
            "this_month": None,
            "overall": None,
            "by_category": [],
        }

    overall_max = max(expenses, key=lambda x: x["amount"])

    today_items = [x for x in expenses if x["expense_date"] == ref_date]
    today_max = max(today_items, key=lambda x: x["amount"]) if today_items else None

    cur_iso = ref_date.isocalendar()
    week_items = [
        x
        for x in expenses
        if x["expense_date"].isocalendar()[:2] == (cur_iso[0], cur_iso[1])
    ]
    week_max = max(week_items, key=lambda x: x["amount"]) if week_items else None

    month_items = [
        x
        for x in expenses
        if x["expense_date"].year == ref_date.year
        and x["expense_date"].month == ref_date.month
    ]
    month_max = max(month_items, key=lambda x: x["amount"]) if month_items else None

    by_category_map = {}
    for item in expenses:
        cat = item["category"]
        if cat not in by_category_map or item["amount"] > by_category_map[cat]["amount"]:
            by_category_map[cat] = item

    by_category = [
        _serialize_expense(item)
        for item in sorted(
            by_category_map.values(), key=lambda x: x["amount"], reverse=True
        )
    ]

    return {
        "today": _serialize_expense(today_max) if today_max else None,
        "this_week": _serialize_expense(week_max) if week_max else None,
        "this_month": _serialize_expense(month_max) if month_max else None,
        "overall": _serialize_expense(overall_max),
        "by_category": by_category,
    }


def detect_anomalies(expenses):
    """Flag unusually high expenses using mean + 1.5 * population standard deviation.

    Runs only when at least 3 valid transaction amounts exist. Never labels
    anomalies as fraud; explains why each flagged amount exceeded the threshold.
    """
    if len(expenses) < 3:
        return []

    amounts = [item["amount"] for item in expenses]
    avg_amount = mean(amounts)
    std_dev = pstdev(amounts)
    threshold = round(avg_amount + 1.5 * std_dev, 2)

    anomalies = []
    for item in expenses:
        if item["amount"] > threshold:
            anomalies.append(
                {
                    "id": item["id"],
                    "title": item["title"],
                    "amount": round(item["amount"], 2),
                    "category": item["category"],
                    "expense_date": item["expense_date"].isoformat(),
                    "threshold": threshold,
                    "explanation": (
                        f"Amount ({round(item['amount'], 2):,.2f}) exceeds the statistical "
                        f"threshold ({threshold:,.2f} = mean {avg_amount:,.2f} + 1.5 * pstdev {std_dev:,.2f})."
                    ),
                }
            )

    anomalies.sort(key=lambda x: x["amount"], reverse=True)
    return anomalies


def forecast_expenses(expenses, reference_date=None):
    """Generate explainable spending forecasts from historical daily averages."""
    ref_date = reference_date or date.today()
    if not expenses:
        return {
            "daily_forecast": 0.0,
            "next_7_day_forecast": 0.0,
            "projected_30_day": 0.0,
            "next_month_forecast": 0.0,
            "next_3_months_forecast": None,
            "category_forecasts": [],
            "trend_direction": "insufficient_data",
            "sufficient_data": False,
            "forecast_period_days": 30,
            "status_message": "Insufficient historical data for a reliable forecast.",
            "method": "Historical active-day mean extrapolated over calendar forecast horizons.",
            "assumptions": "Assumes future spending continues at the historical active-day average rate.",
        }

    daily_totals = defaultdict(float)
    category_totals = defaultdict(float)
    for item in expenses:
        daily_totals[item["expense_date"]] += item["amount"]
        category_totals[item["category"]] += item["amount"]

    active_days = len(daily_totals)
    sorted_dates = sorted(daily_totals.keys())
    ordered_daily_values = [daily_totals[d] for d in sorted_dates]
    daily_avg = round(mean(ordered_daily_values), 2)

    # Exact days in the upcoming calendar month.
    if ref_date.month == 12:
        next_m_year, next_m_month = ref_date.year + 1, 1
    else:
        next_m_year, next_m_month = ref_date.year, ref_date.month + 1
    next_month_days = _days_in_month(next_m_year, next_m_month)

    # Exact days across the next 3 calendar months.
    three_month_days = 0
    y, m = next_m_year, next_m_month
    for _ in range(3):
        three_month_days += _days_in_month(y, m)
        if m == 12:
            y, m = y + 1, 1
        else:
            m += 1

    next_7_day = round(daily_avg * 7, 2)
    projected_30_day = round(daily_avg * 30, 2)
    next_month_forecast = round(daily_avg * next_month_days, 2)

    sufficient_data = active_days >= 3
    sufficient_3m = active_days >= 7
    next_3_months_forecast = (
        round(daily_avg * three_month_days, 2) if sufficient_3m else None
    )

    category_forecasts = []
    for cat, cat_total in sorted(
        category_totals.items(), key=lambda x: x[1], reverse=True
    ):
        cat_daily_rate = cat_total / active_days if active_days > 0 else 0.0
        category_forecasts.append(
            {
                "category": cat,
                "projected_30_day": round(cat_daily_rate * 30, 2),
                "projected_daily": round(cat_daily_rate, 2),
            }
        )

    trend_direction = _compute_trend(ordered_daily_values)
    status_message = (
        f"Forecast based on {active_days} active spending day(s) of historical data."
        if sufficient_data
        else "Insufficient historical data for a reliable forecast."
    )

    return {
        "daily_forecast": daily_avg,
        "next_7_day_forecast": next_7_day,
        "projected_30_day": projected_30_day,
        "next_month_forecast": next_month_forecast,
        "next_3_months_forecast": next_3_months_forecast,
        "category_forecasts": category_forecasts,
        "trend_direction": trend_direction,
        "sufficient_data": sufficient_data,
        "forecast_period_days": 30,
        "status_message": status_message,
        "method": "Historical active-day mean multiplied by the exact number of days in each forecast horizon.",
        "assumptions": (
            "Estimates are based on your recorded transaction history and assume "
            "similar daily spending frequency."
        ),
    }


def generate_insights(
    summary,
    daily_analysis,
    weekly_analysis,
    monthly_analysis,
    category_shares,
    anomalies,
    forecast,
    currency="ETB",
):
    """Generate neutral, data-backed financial observations from computed analytics."""
    if summary["transaction_count"] == 0:
        return [
            "No valid expense transactions were found for the selected period."
        ]

    insights = []

    if category_shares:
        top_cat = category_shares[0]
        insights.append(
            f"{top_cat['category']} is your highest-spending category overall, "
            f"accounting for {top_cat['percentage']:.1f}% ({currency} {top_cat['total']:,.2f}) of total expenses."
        )

    if monthly_analysis["monthly_totals"]:
        latest_month = monthly_analysis["monthly_totals"][-1]
        if latest_month["top_category"]:
            insights.append(
                f"{latest_month['top_category']} is your top spending category in {latest_month['month']}."
            )

    mom_pct = monthly_analysis["month_over_month_pct"]
    if mom_pct is not None:
        direction = "increased" if mom_pct > 0 else "decreased" if mom_pct < 0 else "remained unchanged"
        if mom_pct == 0:
            insights.append("Your spending remained unchanged compared with the previous month.")
        else:
            insights.append(
                f"Your spending {direction} by {abs(mom_pct):.1f}% compared with the previous month."
            )

    wow_pct = weekly_analysis["week_over_week_pct"]
    if wow_pct is not None and wow_pct != 0:
        w_dir = "increased" if wow_pct > 0 else "decreased"
        insights.append(
            f"Weekly spending {w_dir} by {abs(wow_pct):.1f}% compared with the previous week."
        )

    insights.append(
        f"Your daily average spending across {daily_analysis['active_days_count']} active day(s) "
        f"is {currency} {summary['daily_average']:,.2f}."
    )
    insights.append(
        f"Your projected 30-day spending is {currency} {forecast['projected_30_day']:,.2f}."
    )

    if anomalies:
        top_anomaly = anomalies[0]
        insights.append(
            f"You recorded {len(anomalies)} unusually high expense(s), led by "
            f"\"{top_anomaly['title']}\" ({currency} {top_anomaly['amount']:,.2f})."
        )

    return insights


def compute_insights(expenses, reference_date=None, currency="ETB"):
    """Central entry point for the Expense Tracker analytics engine.

    Cleans incoming expense records in memory and computes KPIs, daily/weekly/monthly
    breakdowns, category shares, highest expenses, statistical anomalies, forecasts,
    and dynamic financial observations.
    """
    ref_date = reference_date or date.today()
    cleaned, data_quality = clean_expenses(expenses)

    daily_average = calculate_daily_average(cleaned)
    projected_30_day = round(daily_average * 30, 2)
    category_shares = calculate_category_shares(cleaned, reference_date=ref_date)
    daily_analysis = calculate_daily_analysis(cleaned, reference_date=ref_date)
    weekly_analysis = calculate_weekly_summary(cleaned, reference_date=ref_date)
    monthly_analysis = calculate_monthly_summary(cleaned, reference_date=ref_date)
    highest_expenses = find_highest_expense(cleaned, reference_date=ref_date)
    anomalies = detect_anomalies(cleaned)
    forecast = forecast_expenses(cleaned, reference_date=ref_date)

    total_expenses = round(sum(item["amount"] for item in cleaned), 2)
    tx_count = len(cleaned)
    highest_amt = round(max(item["amount"] for item in cleaned), 2) if cleaned else 0.0
    lowest_amt = round(min(item["amount"] for item in cleaned), 2) if cleaned else 0.0
    avg_tx = round(total_expenses / tx_count, 2) if tx_count > 0 else 0.0

    cur_month_items = [
        item
        for item in cleaned
        if item["expense_date"].year == ref_date.year
        and item["expense_date"].month == ref_date.month
    ]
    cur_month_cats = defaultdict(float)
    for item in cur_month_items:
        cur_month_cats[item["category"]] += item["amount"]
    highest_cat_this_month = (
        max(cur_month_cats.items(), key=lambda x: x[1])[0]
        if cur_month_cats
        else None
    )

    summary = {
        "currency": currency,
        "total_expenses": total_expenses,
        "transaction_count": tx_count,
        "daily_average": daily_average,
        "weekly_average": weekly_analysis["average_weekly_spending"],
        "monthly_average": monthly_analysis["average_monthly_spending"],
        "highest_individual_expense": highest_amt,
        "lowest_individual_expense": lowest_amt,
        "average_transaction_amount": avg_tx,
        "current_month_total": monthly_analysis["current_month_total"],
        "previous_month_total": monthly_analysis["previous_month_total"],
        "month_over_month_diff": monthly_analysis["month_over_month_diff"],
        "month_over_month_pct": monthly_analysis["month_over_month_pct"],
        "highest_category_overall": (
            category_shares[0]["category"] if category_shares else None
        ),
        "lowest_category_overall": (
            category_shares[-1]["category"] if category_shares else None
        ),
        "highest_category_today": daily_analysis["highest_category_today"],
        "highest_category_this_month": highest_cat_this_month,
    }

    insights = generate_insights(
        summary=summary,
        daily_analysis=daily_analysis,
        weekly_analysis=weekly_analysis,
        monthly_analysis=monthly_analysis,
        category_shares=category_shares,
        anomalies=anomalies,
        forecast=forecast,
        currency=currency,
    )

    return {
        "daily_average": daily_average,
        "projected_30_day": projected_30_day,
        "category_shares": category_shares,
        "anomalies": anomalies,
        "data_quality": data_quality,
        "summary": summary,
        "daily_analysis": daily_analysis,
        "weekly_analysis": weekly_analysis,
        "monthly_analysis": monthly_analysis,
        "highest_expenses": highest_expenses,
        "forecast": forecast,
        "insights": insights,
    }
