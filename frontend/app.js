const API_BASE = "http://127.0.0.1:8000/api";

const statusBanner = document.getElementById("status-banner");
const totalSpentEl = document.getElementById("total-spent");
const totalExpensesEl = document.getElementById("total-expenses");
const topCategoryEl = document.getElementById("top-category");
const expenseForm = document.getElementById("expense-form");
const submitBtn = document.getElementById("submit-btn");
const titleInput = document.getElementById("title");
const amountInput = document.getElementById("amount");
const categoryInput = document.getElementById("category");
const dateInput = document.getElementById("expense_date");
const categoryFilter = document.getElementById("category-filter");
const expensesList = document.getElementById("expenses-list");

let statusTimer = null;

function applySavedTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem("expenseTrackerSettings") || "{}");
    if (saved.darkMode) {
      document.body.classList.add("dark");
    }
  } catch {
    // Ignore storage errors
  }
}

function getPreferredCurrency() {
  try {
    const saved = JSON.parse(localStorage.getItem("expenseTrackerSettings") || "{}");
    return saved.currency || "USD";
  } catch {
    return "USD";
  }
}

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatCurrency(value) {
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: getPreferredCurrency(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

function showBanner(message, type = "error") {
  if (statusTimer) {
    clearTimeout(statusTimer);
    statusTimer = null;
  }
  statusBanner.textContent = message;
  statusBanner.className = `banner ${type}`;

  if (type === "success") {
    statusTimer = setTimeout(() => {
      hideBanner();
    }, 3000);
  }
}

function hideBanner() {
  if (statusTimer) {
    clearTimeout(statusTimer);
    statusTimer = null;
  }
  statusBanner.textContent = "";
  statusBanner.className = "banner hidden";
}

function setEmptyState(message) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = message;
  expensesList.replaceChildren(p);
}

async function fetchSummary() {
  try {
    const response = await fetch(`${API_BASE}/expenses/summary`);
    if (!response.ok) {
      throw new Error(`Summary request failed (${response.status})`);
    }
    const data = await response.json();

    const totalSpent = data.total_spent ?? data.total_amount ?? 0;
    const totalCount = data.total_expenses ?? data.count ?? 0;
    const topCategory = data.top_category || "—";

    totalSpentEl.textContent = formatCurrency(totalSpent);
    totalExpensesEl.textContent = String(totalCount);
    topCategoryEl.textContent = String(topCategory);
  } catch (err) {
    showBanner(
      `Unable to reach backend at ${API_BASE}. Make sure FastAPI is running.`,
      "error"
    );
    throw err;
  }
}

function renderExpenses(expenses) {
  if (!Array.isArray(expenses) || expenses.length === 0) {
    const activeFilter = categoryFilter.value;
    setEmptyState(
      activeFilter
        ? `No expenses found in "${activeFilter}".`
        : "No expenses recorded yet. Add your first expense above!"
    );
    return;
  }

  const fragment = document.createDocumentFragment();

  expenses.forEach((expense) => {
    const item = document.createElement("article");
    item.className = "expense-item";

    const info = document.createElement("div");
    info.className = "expense-info";

    const title = document.createElement("span");
    title.className = "expense-title";
    title.textContent = expense.title ?? "Untitled Expense";

    const meta = document.createElement("div");
    meta.className = "expense-meta";

    const badge = document.createElement("span");
    badge.className = "category-badge";
    badge.textContent = expense.category ?? "Other";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = expense.expense_date ?? "";

    meta.appendChild(badge);
    if (dateSpan.textContent) {
      meta.appendChild(dateSpan);
    }

    info.appendChild(title);
    info.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "expense-actions";

    const amount = document.createElement("span");
    amount.className = "expense-amount";
    amount.textContent = formatCurrency(expense.amount);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-danger";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => {
      handleDeleteExpense(expense.id, deleteBtn);
    });

    actions.appendChild(amount);
    actions.appendChild(deleteBtn);

    item.appendChild(info);
    item.appendChild(actions);
    fragment.appendChild(item);
  });

  expensesList.replaceChildren(fragment);
}

async function fetchExpenses(category = "") {
  try {
    const url = category
      ? `${API_BASE}/expenses?category=${encodeURIComponent(category)}`
      : `${API_BASE}/expenses`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Expenses request failed (${response.status})`);
    }

    const expenses = await response.json();
    renderExpenses(expenses);
  } catch (err) {
    setEmptyState("Could not load expenses from backend.");
    showBanner(
      `Unable to reach backend at ${API_BASE}. Make sure FastAPI is running.`,
      "error"
    );
    throw err;
  }
}

async function refreshData() {
  try {
    await Promise.all([fetchSummary(), fetchExpenses(categoryFilter.value)]);
    if (statusBanner.classList.contains("error")) {
      hideBanner();
    }
  } catch {
    // Error banner already displayed by fetch helpers
  }
}

async function handleFormSubmit(event) {
  event.preventDefault();

  const payload = {
    title: titleInput.value.trim(),
    amount: parseFloat(amountInput.value),
    category: categoryInput.value,
    expense_date: dateInput.value,
  };

  if (!payload.title || !payload.category || !payload.expense_date || !(payload.amount > 0)) {
    showBanner("Please fill in all fields with valid values.", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Adding...";

  try {
    const response = await fetch(`${API_BASE}/expenses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let detail = `Failed to add expense (${response.status})`;
      try {
        const errBody = await response.json();
        if (errBody && errBody.detail) {
          detail = typeof errBody.detail === "string"
            ? errBody.detail
            : JSON.stringify(errBody.detail);
        }
      } catch {
        // Ignore JSON parse errors on error response
      }
      throw new Error(detail);
    }

    expenseForm.reset();
    dateInput.value = getTodayDateString();
    await refreshData();
    showBanner("Expense added successfully.", "success");
  } catch (err) {
    showBanner(err.message || "Unable to save expense.", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Add Expense";
  }
}

async function handleDeleteExpense(id, buttonEl) {
  if (id === undefined || id === null) {
    showBanner("Cannot delete expense: missing ID.", "error");
    return;
  }

  buttonEl.disabled = true;
  buttonEl.textContent = "Deleting...";

  try {
    const response = await fetch(`${API_BASE}/expenses/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error(`Failed to delete expense (${response.status})`);
    }

    await refreshData();
    showBanner("Expense deleted.", "success");
  } catch (err) {
    buttonEl.disabled = false;
    buttonEl.textContent = "Delete";
    showBanner(
      err.message || `Unable to reach backend at ${API_BASE}.`,
      "error"
    );
  }
}

document.addEventListener("DOMContentLoaded", () => {
  applySavedTheme();
  dateInput.value = getTodayDateString();
  expenseForm.addEventListener("submit", handleFormSubmit);
  categoryFilter.addEventListener("change", () => {
    fetchExpenses(categoryFilter.value).catch(() => {});
  });
  refreshData();
});
