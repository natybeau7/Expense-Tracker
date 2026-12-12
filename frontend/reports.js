const API_BASE = "http://127.0.0.1:8000/api";

const statusBanner = document.getElementById("status-banner");
const periodFilter = document.getElementById("period-filter");
const totalSpentEl = document.getElementById("rep-total-spent");
const totalCountEl = document.getElementById("rep-total-count");
const topCategoryEl = document.getElementById("rep-top-category");
const categoryBreakdownEl = document.getElementById("category-breakdown");
const monthlyBreakdownEl = document.getElementById("monthly-breakdown");

let allExpenses = [];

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

function showBanner(message) {
  statusBanner.textContent = message;
  statusBanner.className = "banner error";
}

function hideBanner() {
  statusBanner.textContent = "";
  statusBanner.className = "banner hidden";
}

function setEmptyState(container, message) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = message;
  container.replaceChildren(p);
}

function filterByPeriod(expenses, period) {
  if (period === "all") return expenses;

  const now = new Date();
  let cutoff = new Date(now);

  if (period === "30d") {
    cutoff.setDate(now.getDate() - 30);
  } else if (period === "3m") {
    cutoff.setMonth(now.getMonth() - 3);
  } else if (period === "6m") {
    cutoff.setMonth(now.getMonth() - 6);
  } else if (period === "ytd") {
    cutoff = new Date(now.getFullYear(), 0, 1);
  }

  return expenses.filter((exp) => {
    if (!exp.expense_date) return false;
    const d = new Date(`${exp.expense_date}T00:00:00`);
    return !Number.isNaN(d.getTime()) && d >= cutoff;
  });
}

function renderBreakdown(container, entries, total, emptyMsg) {
  if (entries.length === 0) {
    setEmptyState(container, emptyMsg);
    return;
  }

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

    const pct = total > 0 ? Math.round((entry.amount / total) * 100) : 0;
    const val = document.createElement("span");
    val.className = "breakdown-value";
    val.textContent = `${formatCurrency(entry.amount)} (${pct}%)`;

    header.appendChild(name);
    header.appendChild(val);

    const track = document.createElement("div");
    track.className = "progress-track";

    const fill = document.createElement("div");
    fill.className = "progress-fill";
    const barPct = maxVal > 0 ? Math.round((entry.amount / maxVal) * 100) : 0;
    fill.style.width = `${barPct}%`;

    track.appendChild(fill);
    row.appendChild(header);
    row.appendChild(track);
    fragment.appendChild(row);
  });

  container.replaceChildren(fragment);
}

function renderReports() {
  const filtered = filterByPeriod(allExpenses, periodFilter.value);
  const totalSpent = filtered.reduce((sum, e) => sum + Number(e.amount ?? 0), 0);

  const byCategory = new Map();
  const byMonth = new Map();

  filtered.forEach((e) => {
    const cat = e.category || "Other";
    const amt = Number(e.amount ?? 0);
    byCategory.set(cat, (byCategory.get(cat) || 0) + amt);

    const monthKey = e.expense_date ? String(e.expense_date).slice(0, 7) : "Unknown";
    byMonth.set(monthKey, (byMonth.get(monthKey) || 0) + amt);
  });

  const categoryEntries = Array.from(byCategory.entries())
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);

  const monthEntries = Array.from(byMonth.entries())
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => a.label.localeCompare(b.label));

  totalSpentEl.textContent = formatCurrency(totalSpent);
  totalCountEl.textContent = String(filtered.length);
  topCategoryEl.textContent = categoryEntries.length > 0 ? categoryEntries[0].label : "—";

  renderBreakdown(
    categoryBreakdownEl,
    categoryEntries,
    totalSpent,
    "No category data for the selected period."
  );

  renderBreakdown(
    monthlyBreakdownEl,
    monthEntries,
    totalSpent,
    "No monthly data for the selected period."
  );
}

async function fetchReportData() {
  try {
    const response = await fetch(`${API_BASE}/expenses`);
    if (!response.ok) {
      throw new Error(`Expenses request failed (${response.status})`);
    }
    const data = await response.json();
    allExpenses = Array.isArray(data) ? data : [];
    hideBanner();
    renderReports();
  } catch {
    setEmptyState(categoryBreakdownEl, "Could not load report data.");
    setEmptyState(monthlyBreakdownEl, "Could not load report data.");
    showBanner(
      `Unable to reach backend at ${API_BASE}. Make sure FastAPI is running.`
    );
  }
}

document.addEventListener("DOMContentLoaded", () => {
  applySavedTheme();
  periodFilter.addEventListener("change", renderReports);
  fetchReportData();
});
