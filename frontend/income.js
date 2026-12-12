const API_BASE = "http://127.0.0.1:8000/api";
const INCOME_STORAGE_KEY = "expenseTrackerIncome";

const statusBanner = document.getElementById("status-banner");
const totalIncomeEl = document.getElementById("total-income");
const totalCountEl = document.getElementById("total-income-count");
const topCategoryEl = document.getElementById("top-income-category");
const incomeForm = document.getElementById("income-form");
const submitBtn = document.getElementById("income-submit-btn");
const titleInput = document.getElementById("income-title");
const amountInput = document.getElementById("income-amount");
const categoryInput = document.getElementById("income-category");
const dateInput = document.getElementById("income-date");
const incomeFilter = document.getElementById("income-filter");
const incomeList = document.getElementById("income-list");

let allIncome = [];
let usingLocalFallback = false;
let statusTimer = null;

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

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
      statusBanner.textContent = "";
      statusBanner.className = "banner hidden";
    }, 3000);
  }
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

function saveLocalIncome(list) {
  localStorage.setItem(INCOME_STORAGE_KEY, JSON.stringify(list));
}

function renderSummary() {
  const total = allIncome.reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
  const byCategory = new Map();
  allIncome.forEach((item) => {
    const cat = item.category || "Other";
    byCategory.set(cat, (byCategory.get(cat) || 0) + Number(item.amount ?? 0));
  });

  let topCat = "—";
  let topAmt = -1;
  byCategory.forEach((amt, cat) => {
    if (amt > topAmt) {
      topAmt = amt;
      topCat = cat;
    }
  });

  totalIncomeEl.textContent = formatCurrency(total);
  totalCountEl.textContent = String(allIncome.length);
  topCategoryEl.textContent = topCat;
}

function renderIncomeList() {
  const filterVal = incomeFilter.value;
  const filtered = filterVal
    ? allIncome.filter((i) => i.category === filterVal)
    : allIncome;

  if (filtered.length === 0) {
    const p = document.createElement("p");
    p.className = "empty-state";
    p.textContent = filterVal
      ? `No income entries found in "${filterVal}".`
      : "No income recorded yet. Add your first income entry above!";
    incomeList.replaceChildren(p);
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((item) => {
    const row = document.createElement("article");
    row.className = "expense-item";

    const info = document.createElement("div");
    info.className = "expense-info";

    const title = document.createElement("span");
    title.className = "expense-title";
    title.textContent = item.title ?? item.source ?? "Income";

    const meta = document.createElement("div");
    meta.className = "expense-meta";

    const badge = document.createElement("span");
    badge.className = "category-badge";
    badge.textContent = item.category ?? "Other";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = item.income_date ?? item.date ?? "";

    meta.appendChild(badge);
    if (dateSpan.textContent) meta.appendChild(dateSpan);

    info.appendChild(title);
    info.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "expense-actions";

    const amount = document.createElement("span");
    amount.className = "expense-amount";
    amount.style.color = "var(--success)";
    amount.textContent = `+${formatCurrency(item.amount)}`;

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => handleDeleteIncome(item.id, delBtn));

    actions.appendChild(amount);
    actions.appendChild(delBtn);

    row.appendChild(info);
    row.appendChild(actions);
    fragment.appendChild(row);
  });

  incomeList.replaceChildren(fragment);
}

async function fetchIncome() {
  try {
    const response = await fetch(`${API_BASE}/income`);
    if (!response.ok) throw new Error("Backend /api/income unavailable");
    const data = await response.json();
    allIncome = Array.isArray(data) ? data : [];
    usingLocalFallback = false;
  } catch {
    allIncome = getLocalIncome();
    usingLocalFallback = true;
  }
  renderSummary();
  renderIncomeList();
}

async function handleIncomeSubmit(event) {
  event.preventDefault();

  const payload = {
    title: titleInput.value.trim(),
    amount: parseFloat(amountInput.value),
    category: categoryInput.value,
    income_date: dateInput.value,
  };

  if (!payload.title || !payload.category || !payload.income_date || !(payload.amount > 0)) {
    showBanner("Please fill in all fields with valid values.", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Adding...";

  try {
    if (!usingLocalFallback) {
      const response = await fetch(`${API_BASE}/income`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("Fallback to local");
      await fetchIncome();
    } else {
      const list = getLocalIncome();
      list.unshift({ id: Date.now(), ...payload });
      saveLocalIncome(list);
      allIncome = list;
      renderSummary();
      renderIncomeList();
    }

    incomeForm.reset();
    dateInput.value = getTodayDateString();
    showBanner("Income added successfully.", "success");
  } catch {
    const list = getLocalIncome();
    list.unshift({ id: Date.now(), ...payload });
    saveLocalIncome(list);
    allIncome = list;
    usingLocalFallback = true;
    renderSummary();
    renderIncomeList();
    incomeForm.reset();
    dateInput.value = getTodayDateString();
    showBanner("Income saved locally.", "success");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Add Income";
  }
}

async function handleDeleteIncome(id, buttonEl) {
  buttonEl.disabled = true;
  buttonEl.textContent = "Deleting...";

  try {
    if (!usingLocalFallback) {
      const response = await fetch(`${API_BASE}/income/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Delete failed");
      await fetchIncome();
    } else {
      const list = getLocalIncome().filter((i) => i.id !== id);
      saveLocalIncome(list);
      allIncome = list;
      renderSummary();
      renderIncomeList();
    }
    showBanner("Income entry deleted.", "success");
  } catch {
    const list = getLocalIncome().filter((i) => i.id !== id);
    saveLocalIncome(list);
    allIncome = list;
    renderSummary();
    renderIncomeList();
    showBanner("Income entry deleted.", "success");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  applySavedTheme();
  dateInput.value = getTodayDateString();
  incomeForm.addEventListener("submit", handleIncomeSubmit);
  incomeFilter.addEventListener("change", renderIncomeList);
  fetchIncome();
});
