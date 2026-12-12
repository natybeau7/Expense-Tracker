"""Live HTTP integration tests for FastAPI + SQLAlchemy + Analytics."""

from datetime import date, timedelta
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request


PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
VENV_PYTHON = PROJECT_ROOT / ".venv" / "bin" / "python"


def _find_free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _http_json(method, url, payload=None, token=None):
    headers = {"Accept": "application/json"}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw)
        except ValueError:
            body = raw
        return exc.code, body


class TestLiveAnalyticsIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp_dir = tempfile.TemporaryDirectory()
        db_path = Path(cls._tmp_dir.name) / "integration_test.db"
        cls.port = _find_free_port()
        cls.base_url = f"http://127.0.0.1:{cls.port}/api"

        env = os.environ.copy()
        env["DATABASE_URL"] = f"sqlite:///{db_path}"
        env["SECRET_KEY"] = "integration-test-secret-key"

        python_exe = str(VENV_PYTHON if VENV_PYTHON.exists() else Path(os.sys.executable))
        cls.server = subprocess.Popen(
            [
                python_exe,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(cls.port),
            ],
            cwd=str(BACKEND_DIR),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        # Wait until /api/health responds.
        deadline = time.time() + 15
        while time.time() < deadline:
            try:
                status, _ = _http_json("GET", f"{cls.base_url}/health")
                if status == 200:
                    return
            except urllib.error.URLError:
                time.sleep(0.2)

        cls.tearDownClass()
        raise RuntimeError("FastAPI test server failed to start in time")

    @classmethod
    def tearDownClass(cls):
        if hasattr(cls, "server") and cls.server.poll() is None:
            cls.server.terminate()
            try:
                cls.server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                cls.server.kill()
        if hasattr(cls, "_tmp_dir"):
            cls._tmp_dir.cleanup()

    def test_end_to_end_auth_isolation_and_analytics(self):
        # 1. Unauthenticated request must be rejected with 401.
        status, _ = _http_json("GET", f"{self.base_url}/analytics")
        self.assertEqual(status, 401)

        # 2. Register User A and User B.
        status, reg_a = _http_json(
            "POST",
            f"{self.base_url}/auth/register",
            {
                "email": "usera@example.com",
                "full_name": "User A",
                "password": "Password123!",
            },
        )
        self.assertEqual(status, 201)
        token_a = reg_a["access_token"]

        status, reg_b = _http_json(
            "POST",
            f"{self.base_url}/auth/register",
            {
                "email": "userb@example.com",
                "full_name": "User B",
                "password": "Password123!",
            },
        )
        self.assertEqual(status, 201)
        token_b = reg_b["access_token"]

        # 3. Empty analytics for User A.
        status, empty_analytics = _http_json(
            "GET", f"{self.base_url}/analytics", token=token_a
        )
        self.assertEqual(status, 200)
        self.assertEqual(float(empty_analytics["daily_average"]), 0.0)
        self.assertEqual(empty_analytics["category_shares"], [])
        self.assertEqual(empty_analytics["anomalies"], [])

        # 4. Create expenses for User A and User B.
        today = date.today()
        user_a_expenses = [
            {"title": "Coffee", "amount": 50.0, "category": "Food", "expense_date": (today - timedelta(days=2)).isoformat()},
            {"title": "Bus", "amount": 30.0, "category": "Transport", "expense_date": (today - timedelta(days=1)).isoformat()},
            {"title": "Lunch", "amount": 120.0, "category": "Food", "expense_date": today.isoformat()},
            {"title": "Laptop Repair", "amount": 5000.0, "category": "Other", "expense_date": today.isoformat()},
        ]
        for exp in user_a_expenses:
            code, _ = _http_json("POST", f"{self.base_url}/expenses", exp, token=token_a)
            self.assertEqual(code, 201)

        code, _ = _http_json(
            "POST",
            f"{self.base_url}/expenses",
            {"title": "User B Secret", "amount": 9999.0, "category": "Shopping", "expense_date": today.isoformat()},
            token=token_b,
        )
        self.assertEqual(code, 201)

        # 5. Verify User A analytics (isolated from User B's 9999.0 expense).
        status, data_a = _http_json(
            "GET", f"{self.base_url}/analytics?period=all", token=token_a
        )
        self.assertEqual(status, 200)
        self.assertEqual(data_a["summary"]["transaction_count"], 4)
        self.assertEqual(float(data_a["summary"]["total_expenses"]), 5200.0)
        self.assertEqual(data_a["category_shares"][0]["category"], "Other")
        self.assertEqual(len(data_a["anomalies"]), 1)
        self.assertEqual(data_a["anomalies"][0]["title"], "Laptop Repair")
        self.assertEqual(data_a["highest_expenses"]["today"]["title"], "Laptop Repair")
        self.assertEqual(data_a["data_quality"]["valid_records"], 4)
        self.assertTrue(len(data_a["insights"]) >= 3)

        # 6. Verify period filters all return 200.
        for period in ("today", "week", "month", "year"):
            code, p_data = _http_json(
                "GET", f"{self.base_url}/analytics?period={period}", token=token_a
            )
            self.assertEqual(code, 200)
            self.assertIn("summary", p_data)

        # 7. Verify User B analytics only sees User B's single expense.
        status, data_b = _http_json(
            "GET", f"{self.base_url}/analytics", token=token_b
        )
        self.assertEqual(status, 200)
        self.assertEqual(data_b["summary"]["transaction_count"], 1)
        self.assertEqual(float(data_b["summary"]["total_expenses"]), 9999.0)
        self.assertEqual(data_b["anomalies"], [])


if __name__ == "__main__":
    unittest.main()
