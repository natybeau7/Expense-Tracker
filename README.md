# Expense Tracker

A lightweight full-stack expense tracking application with a FastAPI + SQLAlchemy + PostgreSQL (with SQLite fallback) backend and a static HTML/JS frontend. The backend provides JWT-authenticated REST endpoints to register, log in, and manage per-user expenses and category summaries.

## Prerequisites

- Python 3.10+
- PostgreSQL running locally (optional for local dev; falls back to SQLite if `DATABASE_URL` is unset)

## Backend Quick Start

Run the following commands from the project root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your PostgreSQL URL and a strong SECRET_KEY
uvicorn app.main:app --reload --port 8000
```

Then open http://localhost:8000/docs to see the API documentation.

## Backend Endpoints

### Health & Auth
- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`

### Expenses (Bearer token required)
- `GET /api/expenses`
- `GET /api/expenses/summary`
- `POST /api/expenses`
- `PATCH /api/expenses/{expense_id}`
- `DELETE /api/expenses/{expense_id}`

## Frontend Structure

- `frontend/index.html` — Dashboard (KPIs, charts, recent transactions)
- `frontend/expenses.html` — Expense management (add, edit, filter, delete)
- `frontend/income.html` — Income management (add, edit, filter, delete)
- `frontend/transactions.html` — Combined transaction history (search, filter, sort)
- `frontend/budgets.html` — Monthly budget limits and category progress
- `frontend/reports-analytics.html` — Period performance summaries and analytics charts
- `frontend/settings.html` — Profile, currency/dark-mode preferences, and data management
- `frontend/style.css` & `frontend/tailwind-config.js` — Shared styling and theme tokens
- `frontend/app.js` — Shared client logic wired to `http://127.0.0.1:8000/api`

## Running the Frontend Locally

1. Start the FastAPI backend server on `http://127.0.0.1:8000`.
2. Serve the `frontend/` directory with Python's built-in HTTP server:

   ```bash
   cd frontend
   python3 -m http.server 5500
   ```

   *(On Windows, use `python -m http.server 5500` if `python3` is not available.)*

3. Open [http://127.0.0.1:5500](http://127.0.0.1:5500) in your browser.
