const API_BASE = "http://127.0.0.1:8000/api";

const statusBanner = document.getElementById("status-banner");
const totalLimitEl = document.getElementById("total-budget-limit");
const totalSpentEl = document.getElementById("total-budget-spent");
const totalRemainingEl = document.getElementById("total-budget-remaining");
const budgetForm = document.getElementById("budget-form");
const budgetSubmitBtn = document.getElementById("budget-submit-btn");
const categoryInput = document.getElementById("budget-category");
const limitInput = document.getElementById("budget-limit");
const spentInput = document.getElementById("budget-spent");
const searchInput = document.getElementById("budget-search");
const cardsGrid = document.getElementById("budget-cards-grid");

let allBudgets = [];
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
  cardsGrid.replaceChildren(p);
}

function renderBudgets() {
  const query = searchInput.value.trim().toLowerCase();

  const totalLimit = allBudgets.reduce((sum, b) => sum + Number(b.limit ?? b.amount ?? 0), 0);
  const totalSpent = allBudgets.reduce((sum, b) => sum + Number(b.spent ?? 0), 0);
  const remaining = totalLimit - totalSpent;

  totalLimitEl.textContent = formatCurrency(totalLimit);
  totalSpentEl.textContent = formatCurrency(totalSpent);
  totalRemainingEl.textContent = formatCurrency(remaining);

  const filtered = query
    ? allBudgets.filter((b) => String(b.category ?? "").toLowerCase().includes(query))
    : allBudgets;

  if (filtered.length === 0) {
    setEmptyState(
      query
        ? `No budgets matching "${searchInput.value.trim()}".`
        : "No budgets set yet. Create your first budget on the left."
    );
    return;
  }

  const fragment = document.createDocumentFragment();

  filtered.forEach((b) => {
    const limit = Number(b.limit ?? b.amount ?? 0);
    const spent = Number(b.spent ?? 0);
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    const barWidth = Math.min(Math.max(pct, 0), 100);
    const rem = limit - spent;

    let statusClass = "ok";
    let statusText = `On Track (${pct}%)`;
    if (pct > 100) {
      statusClass = "danger";
      statusText = `Exceeded (${pct}%)`;
    } else if (pct >= 80) {
      statusClass = "warning";
      statusText = `Warning (${pct}%)`;
    }

    const card = document.createElement("article");
    card.className = "card budget-card";

    const header = document.createElement("div");
    header.className = "budget-card-header";

    const titleWrap = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "budget-card-title";
    title.textContent = b.category ?? "Other";

    const sub = document.createElement("p");
    sub.className = "budget-card-sub";
    sub.textContent = `Limit: ${formatCurrency(limit)}`;

    titleWrap.appendChild(title);
    titleWrap.appendChild(sub);

    const badge = document.createElement("span");
    badge.className = `status-badge ${statusClass}`;
    badge.textContent = statusText;

    header.appendChild(titleWrap);
    header.appendChild(badge);

    const track = document.createElement("div");
    track.className = "progress-track";
    const fill = document.createElement("div");
    fill.className = `progress-fill ${statusClass === "ok" ? "" : statusClass}`.trim();
    fill.style.width = `${barWidth}%`;
    track.appendChild(fill);

    const footer = document.createElement("div");
    footer.className = "budget-card-footer";

    const spentSpan = document.createElement("span");
    spentSpan.textContent = `Spent: ${formatCurrency(spent)}`;

    const remSpan = document.createElement("span");
    remSpan.textContent =
      rem < 0 ? `Over: ${formatCurrency(Math.abs(rem))}` : `Left: ${formatCurrency(rem)}`;

    footer.appendChild(spentSpan);
    footer.appendChild(remSpan);

    card.appendChild(header);
    card.appendChild(track);
    card.appendChild(footer);

    if (b.id !== undefined && b.id !== null) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => handleDeleteBudget(b.id, delBtn));
      card.appendChild(delBtn);
    }

    fragment.appendChild(card);
  });

  cardsGrid.replaceChildren(fragment);
}

async function fetchBudgets() {
  try {
    const response = await fetch(`${API_BASE}/budgets`);
    if (!response.ok) {
      throw new Error(`Budgets request failed (${response.status})`);
    }
    const data = await response.json();
    allBudgets = Array.isArray(data) ? data : [];
    renderBudgets();
    if (statusBanner.classList.contains("error")) {
      hideBanner();
    }
  } catch (err) {
    setEmptyState("Could not load budgets from backend.");
    showBanner(
      `Unable to load budgets from ${API_BASE}/budgets. Ensure FastAPI is running and supports /api/budgets.`,
      "error"
    );
  }
}

async function handleBudgetSubmit(event) {
  event.preventDefault();

  const payload = {
    category: categoryInput.value,
    limit: parseFloat(limitInput.value),
    spent: spentInput.value === "" ? 0 : parseFloat(spentInput.value),
  };

  if (!payload.category || !(payload.limit > 0) || payload.spent < 0) {
    showBanner("Please enter a valid category and positive spending limit.", "error");
    return;
  }

  budgetSubmitBtn.disabled = true;
  budgetSubmitBtn.textContent = "Saving...";

  try {
    const response = await fetch(`${API_BASE}/budgets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Failed to save budget (${response.status})`);
    }

    budgetForm.reset();
    await fetchBudgets();
    showBanner("Budget saved successfully.", "success");
  } catch (err) {
    showBanner(err.message || "Unable to save budget.", "error");
  } finally {
    budgetSubmitBtn.disabled = false;
    budgetSubmitBtn.textContent = "Save Budget";
  }
}

async function handleDeleteBudget(id, buttonEl) {
  buttonEl.disabled = true;
  buttonEl.textContent = "Deleting...";

  try {
    const response = await fetch(`${API_BASE}/budgets/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(`Failed to delete budget (${response.status})`);
    }
    await fetchBudgets();
    showBanner("Budget deleted.", "success");
  } catch (err) {
    buttonEl.disabled = false;
    buttonEl.textContent = "Delete";
    showBanner(err.message || "Unable to delete budget.", "error");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  applySavedTheme();
  budgetForm.addEventListener("submit", handleBudgetSubmit);
  searchInput.addEventListener("input", renderBudgets);
  fetchBudgets();
});
