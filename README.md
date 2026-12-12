# Expense-Tracker
practice project to develope our skill in team work before we start the main project. Each of u have to create ur own branch, do what u have to do, and open pull request.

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
