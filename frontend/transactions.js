const API_BASE = "http://127.0.0.1:8000/api";
const INCOME_STORAGE_KEY = "expenseTrackerIncome";

const statusBanner = document.getElementById("status-banner");
const netEl = document.getElementById("tx-net");
const inflowEl = document.getElementById("tx-inflow");
const outflowEl = document.getElementById("tx-outflow");
const searchInput = document.getElementById("tx-search");
const typeFilter = document.getElementById("tx-type-filter");
const txListEl = document.getElementById("tx-list");

let allTransactions = [];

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

function getLocalIncome() {
  try {
    const raw = localStorage.getItem(INCOME_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchIncomeSafe() {
  try {
    const response = await fetch(`${API_BASE}/income`);
    if (response.ok) {
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    }
  } catch {
    // Fallback to localStorage
  }
  return getLocalIncome();
}

function renderTransactions() {
  const q = searchInput.value.trim().toLowerCase();
  const typeVal = typeFilter.value;

  const filtered = allTransactions.filter((tx) => {
    if (typeVal && tx.type !== typeVal) return false;
    if (q) {
      const hay = `${tx.title} ${tx.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    const p = document.createElement("p");
    p.className = "empty-state";
    p.textContent = "No matching transactions found.";
    txListEl.replaceChildren(p);
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((tx) => {
    const row = document.createElement("article");
    row.className = "expense-item";

    const info = document.createElement("div");
    info.className = "expense-info";

    const title = document.createElement("span");
    title.className = "expense-title";
    title.textContent = tx.title;

    const meta = document.createElement("div");
    meta.className = "expense-meta";

    const badge = document.createElement("span");
    badge.className = "category-badge";
    badge.textContent = tx.category;

    const typeSpan = document.createElement("span");
    typeSpan.textContent = tx.type === "income" ? "Income" : "Expense";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = tx.date;

    meta.appendChild(badge);
    meta.appendChild(typeSpan);
    if (tx.date) meta.appendChild(dateSpan);

    info.appendChild(title);
    info.appendChild(meta);

    const amount = document.createElement("span");
    amount.className = "expense-amount";
    if (tx.type === "income") {
      amount.style.color = "var(--success)";
      amount.textContent = `+${formatCurrency(tx.amount)}`;
    } else {
      amount.textContent = `-${formatCurrency(tx.amount)}`;
    }

    row.appendChild(info);
    row.appendChild(amount);
    fragment.appendChild(row);
  });

  txListEl.replaceChildren(fragment);
}

async function initTransactions() {
  const incomes = await fetchIncomeSafe();
  let expenses = [];

  try {
    const response = await fetch(`${API_BASE}/expenses`);
    if (!response.ok) throw new Error("Expenses request failed");
    const data = await response.json();
    expenses = Array.isArray(data) ? data : [];
  } catch {
    showBanner(
      `Unable to reach backend at ${API_BASE}. Showing local income transactions only.`
    );
  }

  const totalInflow = incomes.reduce((sum, i) => sum + Number(i.amount ?? 0), 0);
  const totalOutflow = expenses.reduce((sum, e) => sum + Number(e.amount ?? 0), 0);

  inflowEl.textContent = formatCurrency(totalInflow);
  outflowEl.textContent = formatCurrency(totalOutflow);
  netEl.textContent = formatCurrency(totalInflow - totalOutflow);

  allTransactions = [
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
      category: i.category ?? "Other",
      date: i.income_date ?? i.date ?? "",
      amount: Number(i.amount ?? 0),
    })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)));

  renderTransactions();
}

document.addEventListener("DOMContentLoaded", () => {
  applySavedTheme();
  searchInput.addEventListener("input", renderTransactions);
  typeFilter.addEventListener("change", renderTransactions);
  initTransactions();
});
