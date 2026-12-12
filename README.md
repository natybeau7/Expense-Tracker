# Expense Tracker

Hackathon-ready Vanilla HTML/CSS/JavaScript frontend for the Expense Tracker web application, wired to a FastAPI backend at `http://127.0.0.1:8000/api`.

> Note: Dashboard, Income, and Transactions sections are being developed separately by teammates.

## Project Structure

```text
Expense-Tracker/
├── README.md
└── frontend/
    ├── login.html      # Login & first-time registration with password verification
    ├── dashboard.html  # Dashboard (net balance, income vs expenses, recent activity)
    ├── index.html      # Expenses view (add, filter, delete, summary)
    ├── income.html     # Income view (add, filter, delete, summary)
    ├── transactions.html # Unified Transactions view (search & type filter)
    ├── budgets.html    # Budgets view (category limits & progress)
    ├── reports.html    # Reports & Analytics (period filter, category & monthly breakdown)
    ├── settings.html   # Settings (profile, currency, dark mode, JSON export)
    ├── style.css       # Shared responsive styles & dark mode variables
    ├── auth.js         # First-time password verification, registration, login & session guard
    ├── dashboard.js    # Dashboard page logic
    ├── app.js          # Expenses page logic
    ├── income.js       # Income page logic
    ├── transactions.js # Transactions page logic
    ├── budgets.js      # Budgets page logic
    ├── reports.js      # Reports & Analytics page logic
    └── settings.js     # Settings page logic
```

## Running the Frontend Locally

No build tools or package installations are required. Serve the `frontend/` directory with Python's built-in HTTP server:

```bash
cd frontend && python3 -m http.server 5500
```

Then open [http://127.0.0.1:5500](http://127.0.0.1:5500) in your browser.

## Backend API Endpoints Used

The frontend expects the FastAPI backend to be running at `http://127.0.0.1:8000/api` with CORS enabled for `http://127.0.0.1:5500`:

- `GET /api/expenses/summary` — Returns summary totals (`total_spent`, `total_expenses`, `top_category`)
- `GET /api/expenses` — Lists expenses (supports optional `?category=` query parameter)
- `POST /api/expenses` — Creates a new expense (`title`, `amount`, `category`, `expense_date`)
- `DELETE /api/expenses/{id}` — Deletes an expense by ID
- `GET /api/budgets` — Lists budgets (`category`, `limit`, `spent`)
- `POST /api/budgets` — Creates or updates a budget
- `DELETE /api/budgets/{id}` — Deletes a budget by ID
