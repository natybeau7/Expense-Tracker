# Expense Tracker

A lightweight expense tracking backend built with FastAPI, SQLAlchemy, and PostgreSQL (with SQLite fallback for local development). It provides JWT-authenticated REST endpoints to register, log in, and manage per-user expenses and category summaries.

## Prerequisites

- Python 3.10+
- PostgreSQL running locally

## Quick Start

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

## Endpoints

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
