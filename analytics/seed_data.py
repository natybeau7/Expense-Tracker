"""Synthetic demonstration transaction generator for Expense Tracker.

Generates exactly 30 realistic synthetic expense records distributed over the
last 30 days and submits them to POST /api/expenses using the authenticated
user's Bearer token.

Usage:
    export EXPENSE_TRACKER_API_URL="http://127.0.0.1:8000/api"
    export EXPENSE_TRACKER_EMAIL="your-email@example.com"
    python analytics/seed_data.py

Note:
    Because POST /api/expenses does not enforce an idempotency key on the server,
    this script first fetches existing expenses and skips any matching
    (title, expense_date, amount) tuple to reduce duplicate demo inserts.
"""

from datetime import date, timedelta
import getpass
import json
import os
import urllib.error
import urllib.request


API_BASE = os.getenv("EXPENSE_TRACKER_API_URL", "http://127.0.0.1:8000/api").rstrip("/")

# Exactly 30 realistic transactions across all 6 categories, including 3 high-value
# outliers to demonstrate statistical anomaly detection (mean + 1.5 * pstdev).
_SYNTHETIC_TEMPLATES = [
    ("Breakfast (Demo)", 120.00, "Food", 0),
    ("Bus fare (Demo)", 45.00, "Transport", 1),
    ("Lunch (Demo)", 260.00, "Food", 2),
    ("Mobile recharge (Demo)", 150.00, "Bills", 3),
    ("Groceries (Demo)", 980.00, "Food", 4),
    ("Taxi (Demo)", 220.00, "Transport", 5),
    ("Movie ticket (Demo)", 350.00, "Entertainment", 6),
    ("Dinner (Demo)", 410.00, "Food", 7),
    ("Household supplies (Demo)", 540.00, "Other", 8),
    ("Fuel (Demo)", 1150.00, "Transport", 9),
    ("Internet bill (Demo)", 1200.00, "Bills", 10),
    ("Clothes (Demo)", 1850.00, "Shopping", 11),
    ("Breakfast (Demo)", 135.00, "Food", 12),
    ("Restaurant (Demo)", 760.00, "Food", 13),
    ("Electricity bill (Demo)", 890.00, "Bills", 14),
    ("Shoes (Demo)", 2400.00, "Shopping", 15),
    ("Bus fare (Demo)", 50.00, "Transport", 16),
    ("Lunch (Demo)", 280.00, "Food", 17),
    ("Movie ticket (Demo)", 380.00, "Entertainment", 18),
    ("Groceries (Demo)", 1050.00, "Food", 19),
    ("Taxi (Demo)", 190.00, "Transport", 20),
    ("Household supplies (Demo)", 620.00, "Other", 21),
    ("Emergency car repair (Demo)", 8900.00, "Transport", 22),
    ("Dinner (Demo)", 430.00, "Food", 23),
    ("Mobile recharge (Demo)", 200.00, "Bills", 24),
    ("Clothes (Demo)", 6400.00, "Shopping", 25),
    ("Restaurant (Demo)", 820.00, "Food", 26),
    ("Fuel (Demo)", 1100.00, "Transport", 27),
    ("Electronics & laptop repair (Demo)", 11500.00, "Other", 28),
    ("Electricity bill (Demo)", 920.00, "Bills", 29),
]


def build_synthetic_expenses(reference_date=None):
    """Build exactly 30 synthetic expense payloads matching POST /api/expenses."""
    ref_date = reference_date or date.today()
    records = []
    for title, amount, category, days_ago in _SYNTHETIC_TEMPLATES:
        expense_day = ref_date - timedelta(days=days_ago)
        records.append(
            {
                "title": title,
                "amount": round(float(amount), 2),
                "category": category,
                "expense_date": expense_day.isoformat(),
            }
        )
    return records


def _request_json(method, url, payload=None, token=None):
    """Send an HTTP JSON request using urllib.request and return parsed JSON."""
    headers = {"Accept": "application/json"}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=15) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else None


def get_auth_token():
    """Obtain a Bearer JWT from EXPENSE_TRACKER_TOKEN or via /api/auth/login."""
    env_token = os.getenv("EXPENSE_TRACKER_TOKEN", "").strip()
    if env_token:
        return env_token

    email = os.getenv("EXPENSE_TRACKER_EMAIL") or input("Account email: ").strip()
    password = os.getenv("EXPENSE_TRACKER_PASSWORD") or getpass.getpass("Account password: ")

    login_data = _request_json(
        "POST",
        f"{API_BASE}/auth/login",
        payload={"email": email, "password": password},
    )
    return login_data["access_token"]


def seed_expenses():
    """Authenticate and submit 30 synthetic expenses to POST /api/expenses."""
    try:
        token = get_auth_token()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        print(f"Authentication failed ({exc.code}): {body}")
        return
    except urllib.error.URLError as exc:
        print(f"Connection error during authentication: {exc.reason}")
        return

    existing_keys = set()
    try:
        existing = _request_json("GET", f"{API_BASE}/expenses", token=token) or []
        for item in existing:
            key = (
                item.get("title"),
                str(item.get("expense_date")),
                round(float(item.get("amount", 0)), 2),
            )
            existing_keys.add(key)
    except (urllib.error.HTTPError, urllib.error.URLError) as exc:
        print(f"Warning: could not check existing expenses ({exc}). Proceeding carefully.")

    records = build_synthetic_expenses()
    created = 0
    skipped = 0
    failed = 0

    for record in records:
        key = (record["title"], record["expense_date"], record["amount"])
        if key in existing_keys:
            skipped += 1
            continue

        try:
            _request_json("POST", f"{API_BASE}/expenses", payload=record, token=token)
            created += 1
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            print(f"HTTP error submitting '{record['title']}' ({exc.code}): {body}")
            failed += 1
        except urllib.error.URLError as exc:
            print(f"Connection error submitting '{record['title']}': {exc.reason}")
            failed += 1

    print(
        f"Seed complete: {created} created, {skipped} skipped (already present), {failed} failed "
        f"(total synthetic templates: {len(records)})."
    )


if __name__ == "__main__":
    seed_expenses()
