const API_BASE = "http://127.0.0.1:8000/api";
const INCOME_STORAGE_KEY = "expenseTrackerIncome";

const statusBanner = document.getElementById("status-banner");
const netBalanceEl = document.getElementById("dash-net-balance");
const totalIncomeEl = document.getElementById("dash-total-income");
const totalExpensesEl = document.getElementById("dash-total-expenses");
const recentListEl = document.getElementById("dash-recent-list");
const categoryListEl = document.getElementById("dash-category-list");

function applySavedTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem("expenseTrackerSettings") || "{}");
    if (saved.darkMode) document.body.classList.add("dark");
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
  statusBanner.textContent = message;
  statusBanner.className = `banner ${type}`;
}

function setEmptyState(container, message) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = message;
  container.replaceChildren(p);
}

function getLocalIncome() {
  try {
    const raw = localStorage.getItem(INCOME_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchExpensesSafe() {
  const response = await fetch(`${API_BASE}/expenses`);
  if (!response.ok) {
    throw new Error(`Expenses request failed (${response.status})`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

async function fetchIncomeSafe() {
  try {
    const response = await fetch(`${API_BASE}/income`);
    if (response.ok) {
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    }
  } catch {
    // Fallback to localStorage if /api/income is not on backend
  }
  return getLocalIncome();
}

function renderRecentActivity(expenses, incomes) {
  const combined = [
    ...expenses.map((e) => ({
      type: "expense",
      title: e.title ?? "Expense",
      category: e.category ?? "Other",
      date: e.expense_date ?? "",
      amount: Number(e.amount ?? 0),
    })),
    ...incomes.map((i) => ({
      type: "income",
      title: i.title ?? i.source ?? "Income",
      category: i.category ?? "Income",
      date: i.income_date ?? i.date ?? "",
      amount: Number(i.amount ?? 0),
    })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const recent = combined.slice(0, 6);
  if (recent.length === 0) {
    setEmptyState(recentListEl, "No activity yet. Add an expense or income entry.");
    return;
  }

  const fragment = document.createDocumentFragment();
  recent.forEach((item) => {
    const row = document.createElement("article");
    row.className = "expense-item";

    const info = document.createElement("div");
    info.className = "expense-info";

    const title = document.createElement("span");
    title.className = "expense-title";
    title.textContent = item.title;

    const meta = document.createElement("div");
    meta.className = "expense-meta";

    const badge = document.createElement("span");
    badge.className = "category-badge";
    badge.textContent = item.category;

    const dateSpan = document.createElement("span");
    dateSpan.textContent = item.date;

    meta.appendChild(badge);
    if (item.date) meta.appendChild(dateSpan);

    info.appendChild(title);
    info.appendChild(meta);

    const amount = document.createElement("span");
    amount.className = "expense-amount";
    if (item.type === "income") {
      amount.style.color = "var(--success)";
      amount.textContent = `+${formatCurrency(item.amount)}`;
    } else {
      amount.textContent = `-${formatCurrency(item.amount)}`;
    }

    row.appendChild(info);
    row.appendChild(amount);
    fragment.appendChild(row);
  });

  recentListEl.replaceChildren(fragment);
}

function renderCategories(expenses) {
  if (expenses.length === 0) {
    setEmptyState(categoryListEl, "No expense categories recorded yet.");
    return;
  }

  const totals = new Map();
  let grandTotal = 0;
  expenses.forEach((e) => {
    const cat = e.category || "Other";
    const amt = Number(e.amount ?? 0);
    totals.set(cat, (totals.get(cat) || 0) + amt);
    grandTotal += amt;
  });

  const entries = Array.from(totals.entries())
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const maxVal = Math.max(...entries.map((e) => e.amount), 0);
  const fragment = document.createDocumentFragment();

  entries.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "breakdown-row";

    const header = document.createElement("div");
    header.className = "breakdown-header";

    const name = document.createElement("span");
    name.className = "breakdown-name";
    name.textContent = entry.label;

    const pct = grandTotal > 0 ? Math.round((entry.amount / grandTotal) * 100) : 0;
    const val = document.createElement("span");
    val.className = "breakdown-value";
    val.textContent = `${formatCurrency(entry.amount)} (${pct}%)`;

    header.appendChild(name);
    header.appendChild(val);

    const track = document.createElement("div");
    track.className = "progress-track";
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    fill.style.width = `${maxVal > 0 ? Math.round((entry.amount / maxVal) * 100) : 0}%`;

    track.appendChild(fill);
    row.appendChild(header);
    row.appendChild(track);
    fragment.appendChild(row);
  });

  categoryListEl.replaceChildren(fragment);
}

async function initDashboard() {
  const incomes = await fetchIncomeSafe();
  const totalIncome = incomes.reduce((sum, i) => sum + Number(i.amount ?? 0), 0);
  totalIncomeEl.textContent = formatCurrency(totalIncome);

  try {
    const expenses = await fetchExpensesSafe();
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount ?? 0), 0);
    totalExpensesEl.textContent = formatCurrency(totalExpenses);
    netBalanceEl.textContent = formatCurrency(totalIncome - totalExpenses);
    renderRecentActivity(expenses, incomes);
    renderCategories(expenses);
  } catch {
    totalExpensesEl.textContent = formatCurrency(0);
    netBalanceEl.textContent = formatCurrency(totalIncome);
    renderRecentActivity([], incomes);
    setEmptyState(categoryListEl, "Could not load expense data from backend.");
    showBanner(
      `Unable to reach backend at ${API_BASE}. Showing local income data only.`,
      "error"
    );
  }
}

document.addEventListener("DOMContentLoaded", () => {
  applySavedTheme();
  initDashboard();
});
