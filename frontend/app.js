const API_BASE = "http://127.0.0.1:8000/api";

function toggleSidebar() {
  const sidebar = document.getElementById("app-sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (sidebar) sidebar.classList.toggle("-translate-x-full");
  if (backdrop) backdrop.classList.toggle("hidden");
}

function getTodayLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatETB(num) {
  return (
    "ETB " +
    Number(num || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function showBanner(message, type = "error") {
  const banner = document.getElementById("status-banner");
  const msgEl = document.getElementById("status-message");
  if (!banner || !msgEl) return;
  banner.className = `status-banner status-banner--${type}`;
  msgEl.textContent = message;
  banner.hidden = false;
}

function hideBanner() {
  const banner = document.getElementById("status-banner");
  const msgEl = document.getElementById("status-message");
  if (!banner || !msgEl) return;
  banner.hidden = true;
  msgEl.textContent = "";
}

function getAuthToken() {
  try {
    return localStorage.getItem("expenseTrackerToken") || "";
  } catch (_) {
    return "";
  }
}

function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem("expenseTrackerToken", token);
    } else {
      localStorage.removeItem("expenseTrackerToken");
    }
  } catch (_) {}
}

async function fetchJSON(url, options = {}) {
  const token = getAuthToken();
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, { ...options, headers });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errData = await response.json();
      if (errData && errData.detail) {
        detail =
          typeof errData.detail === "string"
            ? errData.detail
            : JSON.stringify(errData.detail);
      }
    } catch (_) {
      // Ignore JSON parse errors
    }
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }
  if (response.status === 204) return null;
  return response.json();
}

function createBadge(text, variant) {
  const span = document.createElement("span");
  if (variant === "income") {
    span.className =
      "inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm";
  } else if (variant === "expense") {
    span.className =
      "inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm";
  } else {
    span.className =
      "inline-flex px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm";
  }
  span.textContent = text;
  return span;
}

function createIconButton(iconName, label, extraClasses, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `p-1.5 rounded text-light-on-surface-variant ${extraClasses}`;
  btn.setAttribute("aria-label", label);
  const icon = document.createElement("span");
  icon.className = "material-symbols-outlined text-[18px]";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = iconName;
  btn.appendChild(icon);
  btn.addEventListener("click", onClick);
  return btn;
}

function createEmptyRow(colSpan, message) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = colSpan;
  td.className =
    "px-6 py-8 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
  td.textContent = message;
  tr.appendChild(td);
  return tr;
}

function normalizeExpense(item) {
  return {
    id: item.id,
    name: item.title || item.name || "Untitled Expense",
    category: item.category || "Other",
    date: item.expense_date || item.date || "",
    method: item.payment_method || item.method || "Cash",
    notes: item.notes || "",
    amount: Number(item.amount || 0),
    type: "expense",
    status: item.status || "Completed",
  };
}

function normalizeIncome(item) {
  return {
    id: item.id,
    name: item.title || item.name || item.source_name || "Untitled Income",
    category: item.source || item.category || "Salary",
    date: item.income_date || item.date || "",
    method: item.payment_method || item.method || "Bank Transfer",
    notes: item.notes || "",
    amount: Number(item.amount || 0),
    type: "income",
    status: item.status || "Completed",
  };
}

async function fetchExpensesList(category = "") {
  const query = category ? `?category=${encodeURIComponent(category)}` : "";
  const data = await fetchJSON(`${API_BASE}/expenses${query}`);
  const items = Array.isArray(data) ? data : data?.expenses || data?.items || [];
  return items.map(normalizeExpense);
}

async function fetchIncomeList() {
  try {
    const data = await fetchJSON(`${API_BASE}/income`);
    const items = Array.isArray(data) ? data : data?.income || data?.items || [];
    return items.map(normalizeIncome);
  } catch (_) {
    return [];
  }
}

/* ==================== DASHBOARD PAGE ==================== */
function initDashboardPage() {
  const tbody = document.getElementById("recent-transactions-body");
  const searchInput = document.getElementById("global-search");
  const kpiBalance = document.getElementById("kpi-balance");
  const kpiIncome = document.getElementById("kpi-income");
  const kpiExpenses = document.getElementById("kpi-expenses");
  const kpiSavings = document.getElementById("kpi-savings");

  let allTransactions = [];
  let charts = {};

  function renderRecentTable(filterText) {
    if (!tbody) return;
    tbody.textContent = "";
    let list = allTransactions.slice().sort((a, b) => b.date.localeCompare(a.date));
    if (filterText) {
      const q = filterText.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
      );
    }

    const recent = list.slice(0, 6);
    if (recent.length === 0) {
      tbody.appendChild(createEmptyRow(6, "No transactions found."));
      return;
    }

    recent.forEach((tx) => {
      const isIncome = tx.type === "income";
      const tr = document.createElement("tr");
      tr.className =
        "hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors duration-state-change";

      const tdName = document.createElement("td");
      tdName.className =
        "px-6 py-3.5 font-body text-body-md font-bold text-light-on-surface dark:text-dark-on-surface";
      tdName.textContent = tx.name;

      const tdCat = document.createElement("td");
      tdCat.className =
        "px-6 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
      tdCat.textContent = tx.category;

      const tdDate = document.createElement("td");
      tdDate.className =
        "px-6 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums";
      tdDate.textContent = tx.date;

      const tdType = document.createElement("td");
      tdType.className = "px-6 py-3.5";
      tdType.appendChild(
        createBadge(isIncome ? "Income" : "Expense", isIncome ? "income" : "expense")
      );

      const tdAmt = document.createElement("td");
      tdAmt.className = `px-6 py-3.5 text-right font-mono text-mono-md tabular-nums ${
        isIncome ? "text-light-primary dark:text-dark-primary" : "text-expense-red"
      }`;
      tdAmt.textContent = `${isIncome ? "+" : "-"}${formatETB(tx.amount)}`;

      const tdStatus = document.createElement("td");
      tdStatus.className = "px-6 py-3.5";
      const statusWrap = document.createElement("span");
      statusWrap.className =
        "inline-flex items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant";
      const dot = document.createElement("span");
      dot.className = "w-1.5 h-1.5 rounded-full bg-income-green";
      statusWrap.appendChild(dot);
      statusWrap.appendChild(document.createTextNode(tx.status || "Completed"));
      tdStatus.appendChild(statusWrap);

      tr.append(tdName, tdCat, tdDate, tdType, tdAmt, tdStatus);
      tbody.appendChild(tr);
    });
  }

  function renderCharts(expenses, incomes) {
    if (typeof Chart === "undefined") return;
    const isDark = document.documentElement.classList.contains("dark");
    const gridColor = isDark ? "#1E293B" : "#E2E8F0";
    const tickColor = isDark ? "#94A3B8" : "#64748B";

    Object.values(charts).forEach((c) => c && c.destroy());
    charts = {};

    const categoryTotals = {};
    expenses.forEach((e) => {
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + e.amount;
    });
    const catLabels = Object.keys(categoryTotals);
    const catValues = Object.values(categoryTotals);

    const barCanvas = document.getElementById("incomeExpenseChart");
    if (barCanvas) {
      const totalExp = expenses.reduce((s, e) => s + e.amount, 0);
      const totalInc = incomes.reduce((s, i) => s + i.amount, 0);
      charts.bar = new Chart(barCanvas, {
        type: "bar",
        data: {
          labels: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
          datasets: [
            {
              label: "Income (ETB)",
              data: [0, 0, 0, 0, 0, totalInc],
              backgroundColor: "#16A34A",
              borderRadius: 6,
            },
            {
              label: "Expenses (ETB)",
              data: [0, 0, 0, 0, 0, totalExp],
              backgroundColor: "#DC2626",
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: { color: tickColor, usePointStyle: true, boxWidth: 8 },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: tickColor } },
            y: { grid: { color: gridColor }, ticks: { color: tickColor } },
          },
        },
      });
    }

    const doughnutCanvas = document.getElementById("categoryDoughnutChart");
    if (doughnutCanvas) {
      charts.doughnut = new Chart(doughnutCanvas, {
        type: "doughnut",
        data: {
          labels: catLabels.length ? catLabels : ["No Expenses"],
          datasets: [
            {
              data: catValues.length ? catValues : [1],
              backgroundColor: catValues.length
                ? ["#166534", "#16A34A", "#DC2626", "#D97706", "#64748B", "#0284C7", "#7C3AED"]
                : ["#E2E8F0"],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          plugins: {
            legend: {
              position: "bottom",
              labels: { color: tickColor, usePointStyle: true, boxWidth: 8, padding: 14 },
            },
          },
        },
      });
    }

    const lineCanvas = document.getElementById("spendingTrendChart");
    if (lineCanvas) {
      const sortedExp = expenses.slice().sort((a, b) => a.date.localeCompare(b.date));
      let cumulative = 0;
      const trendLabels = [];
      const trendData = [];
      sortedExp.forEach((e) => {
        cumulative += e.amount;
        trendLabels.push(e.date);
        trendData.push(cumulative);
      });
      charts.line = new Chart(lineCanvas, {
        type: "line",
        data: {
          labels: trendLabels.length ? trendLabels : ["Today"],
          datasets: [
            {
              label: "Cumulative Spending (ETB)",
              data: trendData.length ? trendData : [0],
              borderColor: "#166534",
              backgroundColor: "rgba(22, 101, 52, 0.08)",
              fill: true,
              tension: 0.35,
              pointRadius: 3,
              pointBackgroundColor: "#166534",
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: tickColor } },
            y: { grid: { color: gridColor }, ticks: { color: tickColor } },
          },
        },
      });
    }
  }

  async function loadDashboard() {
    try {
      const [summary, expenses, incomes] = await Promise.all([
        fetchJSON(`${API_BASE}/expenses/summary`).catch(() => null),
        fetchExpensesList(),
        fetchIncomeList(),
      ]);

      const totalExp =
        summary?.total_spent ??
        summary?.total_amount ??
        expenses.reduce((acc, e) => acc + e.amount, 0);
      const totalInc = incomes.reduce((acc, i) => acc + i.amount, 0);
      const balance = totalInc - totalExp;
      const savings = Math.max(0, balance);

      if (kpiBalance) kpiBalance.textContent = formatETB(balance);
      if (kpiIncome) kpiIncome.textContent = formatETB(totalInc);
      if (kpiExpenses) kpiExpenses.textContent = formatETB(totalExp);
      if (kpiSavings) kpiSavings.textContent = formatETB(savings);

      allTransactions = [...incomes, ...expenses];
      renderRecentTable(searchInput ? searchInput.value : "");
      renderCharts(expenses, incomes);
      hideBanner();
    } catch (error) {
      showBanner(
        `Unable to connect to backend at ${API_BASE}. Make sure the FastAPI server is running. (${error.message})`,
        "error"
      );
      if (tbody) {
        tbody.textContent = "";
        tbody.appendChild(createEmptyRow(6, "Backend unreachable. Start the API server and refresh."));
      }
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", (e) => renderRecentTable(e.target.value));
  }

  loadDashboard();
}

/* ==================== EXPENSES PAGE ==================== */
function initExpensesPage() {
  const form = document.getElementById("expense-form");
  const editIdInput = document.getElementById("edit-id");
  const nameInput = document.getElementById("expense-name");
  const amountInput = document.getElementById("expense-amount");
  const dateInput = document.getElementById("expense-date");
  const categoryInput = document.getElementById("expense-category");
  const methodInput = document.getElementById("expense-method");
  const notesInput = document.getElementById("expense-notes");
  const formHeading = document.getElementById("form-heading");
  const submitBtnText = document.getElementById("submit-btn-text");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");

  const filterSearch = document.getElementById("filter-search");
  const topSearch = document.getElementById("top-search");
  const filterCategory = document.getElementById("filter-category");
  const totalPill = document.getElementById("expense-total-pill");
  const tbody = document.getElementById("expenses-table-body");

  if (dateInput && !dateInput.value) dateInput.value = getTodayLocalDate();

  let currentExpenses = [];

  function resetForm() {
    if (!form) return;
    form.reset();
    if (editIdInput) editIdInput.value = "";
    if (dateInput) dateInput.value = getTodayLocalDate();
    if (formHeading) formHeading.textContent = "New Expense Entry";
    if (submitBtnText) submitBtnText.textContent = "Save Expense";
    if (cancelEditBtn) cancelEditBtn.classList.add("hidden");
  }

  function startEdit(tx) {
    editIdInput.value = tx.id;
    nameInput.value = tx.name;
    amountInput.value = tx.amount;
    dateInput.value = tx.date || getTodayLocalDate();
    categoryInput.value = tx.category;
    methodInput.value = tx.method || "Telebirr";
    notesInput.value = tx.notes || "";
    formHeading.textContent = "Edit Expense";
    submitBtnText.textContent = "Update Expense";
    cancelEditBtn.classList.remove("hidden");
    nameInput.focus();
  }

  function renderTable() {
    if (!tbody) return;
    tbody.textContent = "";
    const q = ((filterSearch?.value || topSearch?.value) || "").toLowerCase();
    let list = currentExpenses.slice();
    if (q) {
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.notes || "").toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => b.date.localeCompare(a.date));

    const total = list.reduce((acc, t) => acc + t.amount, 0);
    if (totalPill) totalPill.textContent = `Total: -${formatETB(total)}`;

    if (list.length === 0) {
      tbody.appendChild(createEmptyRow(6, "No expenses found. Add an expense using the form."));
      return;
    }

    list.forEach((tx) => {
      const tr = document.createElement("tr");
      tr.className =
        "hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors duration-state-change";

      const tdName = document.createElement("td");
      tdName.className = "px-5 py-3.5";
      const pTitle = document.createElement("p");
      pTitle.className =
        "font-body text-body-md font-bold text-light-on-surface dark:text-dark-on-surface";
      pTitle.textContent = tx.name;
      tdName.appendChild(pTitle);
      if (tx.notes) {
        const pNotes = document.createElement("p");
        pNotes.className = "font-body text-body-sm text-light-on-surface-variant";
        pNotes.textContent = tx.notes;
        tdName.appendChild(pNotes);
      }

      const tdCat = document.createElement("td");
      tdCat.className = "px-5 py-3.5";
      tdCat.appendChild(createBadge(tx.category, "neutral"));

      const tdDate = document.createElement("td");
      tdDate.className =
        "px-5 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums";
      tdDate.textContent = tx.date;

      const tdMethod = document.createElement("td");
      tdMethod.className =
        "px-5 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
      tdMethod.textContent = tx.method;

      const tdAmt = document.createElement("td");
      tdAmt.className =
        "px-5 py-3.5 text-right font-mono text-mono-md text-expense-red tabular-nums";
      tdAmt.textContent = `-${formatETB(tx.amount)}`;

      const tdActions = document.createElement("td");
      tdActions.className = "px-5 py-3.5 text-right";
      const actionGroup = document.createElement("div");
      actionGroup.className = "inline-flex items-center gap-1";
      actionGroup.appendChild(
        createIconButton(
          "edit",
          `Edit ${tx.name}`,
          "hover:text-light-primary hover:bg-light-surface-container",
          () => startEdit(tx)
        )
      );
      actionGroup.appendChild(
        createIconButton(
          "delete",
          `Delete ${tx.name}`,
          "hover:text-expense-red hover:bg-light-error-container",
          () => handleDelete(tx.id)
        )
      );
      tdActions.appendChild(actionGroup);

      tr.append(tdName, tdCat, tdDate, tdMethod, tdAmt, tdActions);
      tbody.appendChild(tr);
    });
  }

  async function loadExpenses() {
    try {
      const cat = filterCategory ? filterCategory.value : "";
      currentExpenses = await fetchExpensesList(cat);
      renderTable();
      hideBanner();
    } catch (error) {
      showBanner(
        `Unable to connect to backend at ${API_BASE}. Make sure the FastAPI server is running. (${error.message})`,
        "error"
      );
      if (tbody) {
        tbody.textContent = "";
        tbody.appendChild(createEmptyRow(6, "Backend unreachable. Start the API server and refresh."));
      }
    }
  }

  async function handleDelete(id) {
    try {
      await fetchJSON(`${API_BASE}/expenses/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await loadExpenses();
      showBanner("Expense deleted.", "success");
    } catch (error) {
      showBanner(`Failed to delete expense: ${error.message}`, "error");
    }
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideBanner();
      const editId = editIdInput.value;
      const payload = {
        title: nameInput.value.trim(),
        amount: parseFloat(amountInput.value),
        expense_date: dateInput.value,
        category: categoryInput.value,
        payment_method: methodInput.value,
        notes: notesInput.value.trim(),
      };

      try {
        if (editId) {
          await fetchJSON(`${API_BASE}/expenses/${encodeURIComponent(editId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          showBanner("Expense updated successfully.", "success");
        } else {
          await fetchJSON(`${API_BASE}/expenses`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          showBanner("Expense added successfully.", "success");
        }
        resetForm();
        await loadExpenses();
      } catch (error) {
        showBanner(`Failed to save expense: ${error.message}`, "error");
      }
    });
  }

  if (cancelEditBtn) cancelEditBtn.addEventListener("click", resetForm);
  if (filterSearch) filterSearch.addEventListener("input", renderTable);
  if (topSearch) topSearch.addEventListener("input", renderTable);
  if (filterCategory) filterCategory.addEventListener("change", loadExpenses);

  loadExpenses();
}

/* ==================== INCOME PAGE ==================== */
function initIncomePage() {
  const form = document.getElementById("income-form");
  const editIdInput = document.getElementById("edit-id");
  const nameInput = document.getElementById("income-name");
  const amountInput = document.getElementById("income-amount");
  const dateInput = document.getElementById("income-date");
  const sourceInput = document.getElementById("income-source");
  const methodInput = document.getElementById("income-method");
  const notesInput = document.getElementById("income-notes");
  const formHeading = document.getElementById("form-heading");
  const submitBtnText = document.getElementById("submit-btn-text");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");

  const filterSearch = document.getElementById("filter-search");
  const topSearch = document.getElementById("top-search");
  const totalPill = document.getElementById("income-total-pill");
  const tbody = document.getElementById("income-table-body");

  if (dateInput && !dateInput.value) dateInput.value = getTodayLocalDate();

  let currentIncome = [];

  function resetForm() {
    if (!form) return;
    form.reset();
    if (editIdInput) editIdInput.value = "";
    if (dateInput) dateInput.value = getTodayLocalDate();
    if (formHeading) formHeading.textContent = "New Income Entry";
    if (submitBtnText) submitBtnText.textContent = "Save Income";
    if (cancelEditBtn) cancelEditBtn.classList.add("hidden");
  }

  function startEdit(tx) {
    editIdInput.value = tx.id;
    nameInput.value = tx.name;
    amountInput.value = tx.amount;
    dateInput.value = tx.date || getTodayLocalDate();
    sourceInput.value = tx.category;
    methodInput.value = tx.method || "Bank Transfer";
    notesInput.value = tx.notes || "";
    formHeading.textContent = "Edit Income";
    submitBtnText.textContent = "Update Income";
    cancelEditBtn.classList.remove("hidden");
    nameInput.focus();
  }

  function renderTable() {
    if (!tbody) return;
    tbody.textContent = "";
    const q = ((filterSearch?.value || topSearch?.value) || "").toLowerCase();
    let list = currentIncome.slice();
    if (q) {
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => b.date.localeCompare(a.date));

    const total = list.reduce((acc, t) => acc + t.amount, 0);
    if (totalPill) totalPill.textContent = `Total: +${formatETB(total)}`;

    if (list.length === 0) {
      tbody.appendChild(createEmptyRow(6, "No income entries found. Add income using the form."));
      return;
    }

    list.forEach((tx) => {
      const tr = document.createElement("tr");
      tr.className =
        "hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors duration-state-change";

      const tdName = document.createElement("td");
      tdName.className = "px-5 py-3.5";
      const pTitle = document.createElement("p");
      pTitle.className =
        "font-body text-body-md font-bold text-light-on-surface dark:text-dark-on-surface";
      pTitle.textContent = tx.name;
      tdName.appendChild(pTitle);
      if (tx.notes) {
        const pNotes = document.createElement("p");
        pNotes.className = "font-body text-body-sm text-light-on-surface-variant";
        pNotes.textContent = tx.notes;
        tdName.appendChild(pNotes);
      }

      const tdSource = document.createElement("td");
      tdSource.className = "px-5 py-3.5";
      tdSource.appendChild(createBadge(tx.category, "income"));

      const tdDate = document.createElement("td");
      tdDate.className =
        "px-5 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums";
      tdDate.textContent = tx.date;

      const tdMethod = document.createElement("td");
      tdMethod.className =
        "px-5 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
      tdMethod.textContent = tx.method;

      const tdAmt = document.createElement("td");
      tdAmt.className =
        "px-5 py-3.5 text-right font-mono text-mono-md text-light-primary dark:text-dark-primary tabular-nums";
      tdAmt.textContent = `+${formatETB(tx.amount)}`;

      const tdActions = document.createElement("td");
      tdActions.className = "px-5 py-3.5 text-right";
      const actionGroup = document.createElement("div");
      actionGroup.className = "inline-flex items-center gap-1";
      actionGroup.appendChild(
        createIconButton(
          "edit",
          `Edit ${tx.name}`,
          "hover:text-light-primary hover:bg-light-surface-container",
          () => startEdit(tx)
        )
      );
      actionGroup.appendChild(
        createIconButton(
          "delete",
          `Delete ${tx.name}`,
          "hover:text-expense-red hover:bg-light-error-container",
          () => handleDelete(tx.id)
        )
      );
      tdActions.appendChild(actionGroup);

      tr.append(tdName, tdSource, tdDate, tdMethod, tdAmt, tdActions);
      tbody.appendChild(tr);
    });
  }

  async function loadIncome() {
    try {
      const data = await fetchJSON(`${API_BASE}/income`);
      const items = Array.isArray(data) ? data : data?.income || data?.items || [];
      currentIncome = items.map(normalizeIncome);
      renderTable();
      hideBanner();
    } catch (error) {
      showBanner(
        `Unable to reach ${API_BASE}/income. (${error.message})`,
        "error"
      );
      if (tbody) {
        tbody.textContent = "";
        tbody.appendChild(createEmptyRow(6, "Income endpoint unreachable."));
      }
    }
  }

  async function handleDelete(id) {
    try {
      await fetchJSON(`${API_BASE}/income/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await loadIncome();
      showBanner("Income deleted.", "success");
    } catch (error) {
      showBanner(`Failed to delete income: ${error.message}`, "error");
    }
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideBanner();
      const editId = editIdInput.value;
      const payload = {
        title: nameInput.value.trim(),
        amount: parseFloat(amountInput.value),
        income_date: dateInput.value,
        source: sourceInput.value,
        payment_method: methodInput.value,
        notes: notesInput.value.trim(),
      };

      try {
        if (editId) {
          await fetchJSON(`${API_BASE}/income/${encodeURIComponent(editId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          showBanner("Income updated successfully.", "success");
        } else {
          await fetchJSON(`${API_BASE}/income`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          showBanner("Income added successfully.", "success");
        }
        resetForm();
        await loadIncome();
      } catch (error) {
        showBanner(`Failed to save income: ${error.message}`, "error");
      }
    });
  }

  if (cancelEditBtn) cancelEditBtn.addEventListener("click", resetForm);
  if (filterSearch) filterSearch.addEventListener("input", renderTable);
  if (topSearch) topSearch.addEventListener("input", renderTable);

  loadIncome();
}

/* ==================== TRANSACTIONS PAGE ==================== */
function initTransactionsPage() {
  const txSearch = document.getElementById("tx-search");
  const topSearch = document.getElementById("top-search");
  const txType = document.getElementById("tx-type");
  const txCategory = document.getElementById("tx-category");
  const txSort = document.getElementById("tx-sort");
  const tbody = document.getElementById("tx-table-body");

  let allTransactions = [];

  function renderTable() {
    if (!tbody) return;
    tbody.textContent = "";

    const q = ((txSearch?.value || topSearch?.value) || "").toLowerCase();
    const type = txType?.value || "";
    const cat = txCategory?.value || "";
    const sort = txSort?.value || "date-desc";

    let list = allTransactions.slice();
    if (q) {
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.method.toLowerCase().includes(q)
      );
    }
    if (type) list = list.filter((t) => t.type === type);
    if (cat) list = list.filter((t) => t.category === cat);

    list.sort((a, b) => {
      if (sort === "date-desc") return b.date.localeCompare(a.date);
      if (sort === "date-asc") return a.date.localeCompare(b.date);
      if (sort === "amount-desc") return b.amount - a.amount;
      return a.amount - b.amount;
    });

    if (list.length === 0) {
      tbody.appendChild(createEmptyRow(7, "No matching transactions found."));
      return;
    }

    list.forEach((tx) => {
      const isIncome = tx.type === "income";
      const tr = document.createElement("tr");
      tr.className =
        "hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors duration-state-change";

      const tdName = document.createElement("td");
      tdName.className =
        "px-6 py-3.5 font-body text-body-md font-bold text-light-on-surface dark:text-dark-on-surface";
      tdName.textContent = tx.name;

      const tdCat = document.createElement("td");
      tdCat.className =
        "px-6 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
      tdCat.textContent = tx.category;

      const tdDate = document.createElement("td");
      tdDate.className =
        "px-6 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums";
      tdDate.textContent = tx.date;

      const tdMethod = document.createElement("td");
      tdMethod.className =
        "px-6 py-3.5 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
      tdMethod.textContent = tx.method;

      const tdType = document.createElement("td");
      tdType.className = "px-6 py-3.5";
      tdType.appendChild(
        createBadge(isIncome ? "Income" : "Expense", isIncome ? "income" : "expense")
      );

      const tdAmt = document.createElement("td");
      tdAmt.className = `px-6 py-3.5 text-right font-mono text-mono-md tabular-nums ${
        isIncome ? "text-light-primary dark:text-dark-primary" : "text-expense-red"
      }`;
      tdAmt.textContent = `${isIncome ? "+" : "-"}${formatETB(tx.amount)}`;

      const tdActions = document.createElement("td");
      tdActions.className = "px-6 py-3.5 text-right";
      const actionGroup = document.createElement("div");
      actionGroup.className = "inline-flex items-center gap-1";

      const editLink = document.createElement("a");
      editLink.href = isIncome ? "income.html" : "expenses.html";
      editLink.className =
        "p-1.5 rounded text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container";
      editLink.setAttribute("aria-label", `Edit ${tx.name}`);
      const editIcon = document.createElement("span");
      editIcon.className = "material-symbols-outlined text-[18px]";
      editIcon.setAttribute("aria-hidden", "true");
      editIcon.textContent = "edit";
      editLink.appendChild(editIcon);

      actionGroup.appendChild(editLink);
      actionGroup.appendChild(
        createIconButton(
          "delete",
          `Delete ${tx.name}`,
          "hover:text-expense-red hover:bg-light-error-container",
          () => handleDelete(tx)
        )
      );
      tdActions.appendChild(actionGroup);

      tr.append(tdName, tdCat, tdDate, tdMethod, tdType, tdAmt, tdActions);
      tbody.appendChild(tr);
    });
  }

  async function loadTransactions() {
    try {
      const [expenses, incomes] = await Promise.all([
        fetchExpensesList(),
        fetchIncomeList(),
      ]);
      allTransactions = [...incomes, ...expenses];
      renderTable();
      hideBanner();
    } catch (error) {
      showBanner(
        `Unable to connect to backend at ${API_BASE}. Make sure the FastAPI server is running. (${error.message})`,
        "error"
      );
      if (tbody) {
        tbody.textContent = "";
        tbody.appendChild(createEmptyRow(7, "Backend unreachable. Start the API server and refresh."));
      }
    }
  }

  async function handleDelete(tx) {
    const endpoint = tx.type === "income" ? "income" : "expenses";
    try {
      await fetchJSON(`${API_BASE}/${endpoint}/${encodeURIComponent(tx.id)}`, {
        method: "DELETE",
      });
      await loadTransactions();
      showBanner("Transaction deleted.", "success");
    } catch (error) {
      showBanner(`Failed to delete transaction: ${error.message}`, "error");
    }
  }

  [txSearch, topSearch, txType, txCategory, txSort].forEach((el) => {
    if (!el) return;
    el.addEventListener("input", renderTable);
    el.addEventListener("change", renderTable);
  });

  loadTransactions();
}

/* ==================== BUDGETS PAGE ==================== */
function initBudgetsPage() {
  const DEFAULT_BUDGETS = [
    { category: "Housing", limit: 15000, spent: 14000 },
    { category: "Groceries", limit: 8000, spent: 5420 },
    { category: "Dining", limit: 4000, spent: 4680 },
    { category: "Transport", limit: 3800, spent: 3200 },
    { category: "Utilities", limit: 4500, spent: 2780 },
    { category: "Healthcare", limit: 3500, spent: 2400 },
  ];

  const form = document.getElementById("budget-form");
  const catInput = document.getElementById("budget-category");
  const limitInput = document.getElementById("budget-limit");
  const spentInput = document.getElementById("budget-spent");
  const searchInput = document.getElementById("budget-search");
  const totalLimitEl = document.getElementById("total-budget-limit");
  const totalSpentEl = document.getElementById("total-budget-spent");
  const totalRemainingEl = document.getElementById("total-budget-remaining");
  const grid = document.getElementById("budget-cards-grid");

  function loadBudgets() {
    try {
      const s = localStorage.getItem("expenseTrackerBudgets");
      if (s) return JSON.parse(s);
      localStorage.setItem("expenseTrackerBudgets", JSON.stringify(DEFAULT_BUDGETS));
    } catch (_) {}
    return DEFAULT_BUDGETS.slice();
  }

  function saveBudgets(list) {
    try {
      localStorage.setItem("expenseTrackerBudgets", JSON.stringify(list));
    } catch (_) {}
  }

  function renderBudgets() {
    if (!grid) return;
    const q = (searchInput?.value || "").toLowerCase();
    let list = loadBudgets();

    const totalLimit = list.reduce((a, b) => a + Number(b.limit), 0);
    const totalSpent = list.reduce((a, b) => a + Number(b.spent), 0);
    const remaining = totalLimit - totalSpent;

    if (totalLimitEl) totalLimitEl.textContent = formatETB(totalLimit);
    if (totalSpentEl) totalSpentEl.textContent = formatETB(totalSpent);
    if (totalRemainingEl) totalRemainingEl.textContent = formatETB(remaining);

    if (q) list = list.filter((b) => b.category.toLowerCase().includes(q));
    grid.textContent = "";

    list.forEach((b) => {
      const pct = Math.round((b.spent / b.limit) * 100);
      const barPct = Math.min(pct, 100);
      const rem = b.limit - b.spent;

      let statusLabel = "On Track";
      let badgeClass =
        "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container";
      let barColor = "bg-income-green";

      if (pct > 100) {
        statusLabel = `Exceeded (${pct}%)`;
        badgeClass =
          "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container";
        barColor = "bg-expense-red";
      } else if (pct >= 80) {
        statusLabel = `Warning (${pct}%)`;
        badgeClass = "bg-warning-bg text-warning-amber";
        barColor = "bg-warning-amber";
      }

      const card = document.createElement("article");
      card.className =
        "h-full bg-light-surface dark:bg-dark-surface border border-light-outline dark:border-dark-outline rounded-md p-5 shadow-sm flex flex-col justify-between gap-4";

      const header = document.createElement("header");
      header.className = "flex items-start justify-between gap-3";

      const titleWrap = document.createElement("div");
      const h3 = document.createElement("h3");
      h3.className = "font-body text-title-md text-light-on-surface dark:text-dark-on-surface";
      h3.textContent = b.category;
      const pLimit = document.createElement("p");
      pLimit.className =
        "font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums";
      pLimit.textContent = `Limit: ${formatETB(b.limit)}`;
      titleWrap.append(h3, pLimit);

      const badge = document.createElement("span");
      badge.className = `px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badgeClass}`;
      badge.textContent = statusLabel;
      header.append(titleWrap, badge);

      const progressWrap = document.createElement("div");
      progressWrap.className = "flex flex-col gap-2";

      const track = document.createElement("div");
      track.className =
        "w-full h-2.5 bg-light-surface-container dark:bg-dark-surface-container rounded-full overflow-hidden";
      const fill = document.createElement("div");
      fill.className = `h-full rounded-full ${barColor}`;
      fill.style.width = `${barPct}%`;
      track.appendChild(fill);

      const meta = document.createElement("div");
      meta.className = "flex items-center justify-between gap-2 text-body-sm";
      const spentSpan = document.createElement("span");
      spentSpan.className =
        "font-body text-body-sm text-light-on-surface dark:text-dark-on-surface tabular-nums";
      spentSpan.textContent = `Spent: ${formatETB(b.spent)}`;
      const remSpan = document.createElement("span");
      remSpan.className = `font-body text-body-sm tabular-nums ${
        rem < 0
          ? "text-expense-red font-bold"
          : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
      }`;
      remSpan.textContent =
        rem < 0 ? `Over: ${formatETB(Math.abs(rem))}` : `Left: ${formatETB(rem)}`;
      meta.append(spentSpan, remSpan);

      progressWrap.append(track, meta);
      card.append(header, progressWrap);
      grid.appendChild(card);
    });
  }

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const cat = catInput.value;
      const limit = parseFloat(limitInput.value);
      const spent = parseFloat(spentInput.value);
      const list = loadBudgets();
      const idx = list.findIndex((b) => b.category === cat);
      if (idx >= 0) {
        list[idx] = { category: cat, limit, spent };
      } else {
        list.push({ category: cat, limit, spent });
      }
      saveBudgets(list);
      form.reset();
      renderBudgets();
    });
  }

  if (searchInput) searchInput.addEventListener("input", renderBudgets);
  renderBudgets();
}

/* ==================== REPORTS & ANALYTICS PAGE ==================== */
function initReportsPage() {
  const dateRange = document.getElementById("date-range");
  const refreshBtn = document.getElementById("analytics-refresh-btn");
  const logoutBtn = document.getElementById("analytics-logout-btn");
  const loadingEl = document.getElementById("analytics-loading");

  const authCard = document.getElementById("analytics-auth-card");
  const authForm = document.getElementById("analytics-auth-form");
  const authModeLoginBtn = document.getElementById("auth-mode-login");
  const authModeRegisterBtn = document.getElementById("auth-mode-register");
  const authFullnameWrap = document.getElementById("auth-fullname-wrap");
  const authFullnameInput = document.getElementById("auth-fullname");
  const authEmailInput = document.getElementById("auth-email");
  const authPasswordInput = document.getElementById("auth-password");
  const authSubmitBtn = document.getElementById("auth-submit-btn");

  let authMode = "login";
  let dailyChart = null;
  let weeklyChart = null;
  let monthlyChart = null;
  let categoryChart = null;

  function formatMoney(amount, currency = "ETB") {
    return (
      `${currency} ` +
      Number(amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }

  function setAuthMode(mode) {
    authMode = mode;
    const isRegister = mode === "register";
    if (authFullnameWrap) authFullnameWrap.classList.toggle("hidden", !isRegister);
    if (authFullnameInput) authFullnameInput.required = isRegister;
    if (authSubmitBtn) {
      authSubmitBtn.textContent = isRegister
        ? "Create Account & Load Analytics"
        : "Sign In & Load Analytics";
    }
    if (authModeLoginBtn && authModeRegisterBtn) {
      authModeLoginBtn.className = isRegister
        ? "px-3 py-1.5 rounded border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-md"
        : "px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md";
      authModeRegisterBtn.className = isRegister
        ? "px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
        : "px-3 py-1.5 rounded border border-light-outline dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-label text-label-md";
    }
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function destroyCharts() {
    if (dailyChart) {
      dailyChart.destroy();
      dailyChart = null;
    }
    if (weeklyChart) {
      weeklyChart.destroy();
      weeklyChart = null;
    }
    if (monthlyChart) {
      monthlyChart.destroy();
      monthlyChart = null;
    }
    if (categoryChart) {
      categoryChart.destroy();
      categoryChart = null;
    }
  }

  function renderCharts(data) {
    if (typeof Chart === "undefined") return;
    destroyCharts();

    const isDark = document.documentElement.classList.contains("dark");
    const gridColor = isDark ? "#1E293B" : "#E2E8F0";
    const tickColor = isDark ? "#94A3B8" : "#64748B";
    const currency = data.summary?.currency || "ETB";

    const dailyCanvas = document.getElementById("repDailyChart");
    const dailyTotals = data.daily_analysis?.daily_totals || [];
    if (dailyCanvas) {
      dailyChart = new Chart(dailyCanvas, {
        type: "line",
        data: {
          labels: dailyTotals.length ? dailyTotals.map((d) => d.date) : ["No Data"],
          datasets: [
            {
              label: `Daily Spend (${currency})`,
              data: dailyTotals.length ? dailyTotals.map((d) => Number(d.total)) : [0],
              borderColor: "#166534",
              backgroundColor: "rgba(22, 101, 52, 0.12)",
              fill: true,
              tension: 0.3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: tickColor } },
            y: { grid: { color: gridColor }, ticks: { color: tickColor } },
          },
        },
      });
    }

    const weeklyCanvas = document.getElementById("repWeeklyChart");
    const weeklyTotals = data.weekly_analysis?.weekly_totals || [];
    if (weeklyCanvas) {
      weeklyChart = new Chart(weeklyCanvas, {
        type: "bar",
        data: {
          labels: weeklyTotals.length ? weeklyTotals.map((w) => w.week) : ["No Data"],
          datasets: [
            {
              label: `Weekly Spend (${currency})`,
              data: weeklyTotals.length ? weeklyTotals.map((w) => Number(w.total)) : [0],
              backgroundColor: "#16A34A",
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: tickColor } },
            y: { grid: { color: gridColor }, ticks: { color: tickColor } },
          },
        },
      });
    }

    const monthCanvas = document.getElementById("repMonthlyChart");
    const monthlyTotals = data.monthly_analysis?.monthly_totals || [];
    if (monthCanvas) {
      monthlyChart = new Chart(monthCanvas, {
        type: "line",
        data: {
          labels: monthlyTotals.length ? monthlyTotals.map((m) => m.month) : ["No Data"],
          datasets: [
            {
              label: `Monthly Spend (${currency})`,
              data: monthlyTotals.length ? monthlyTotals.map((m) => Number(m.total)) : [0],
              borderColor: "#DC2626",
              backgroundColor: "rgba(220, 38, 38, 0.08)",
              fill: true,
              tension: 0.3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: tickColor } },
            y: { grid: { color: gridColor }, ticks: { color: tickColor } },
          },
        },
      });
    }

    const catCanvas = document.getElementById("repCategoryChart");
    const catShares = data.category_shares || [];
    if (catCanvas) {
      categoryChart = new Chart(catCanvas, {
        type: "doughnut",
        data: {
          labels: catShares.length ? catShares.map((c) => c.category) : ["No Data"],
          datasets: [
            {
              data: catShares.length ? catShares.map((c) => Number(c.total)) : [1],
              backgroundColor: catShares.length
                ? ["#166534", "#16A34A", "#DC2626", "#D97706", "#0284C7", "#64748B", "#9333EA"]
                : ["#CBD5E1"],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "65%",
          plugins: {
            legend: {
              position: "bottom",
              labels: { color: tickColor, usePointStyle: true, boxWidth: 8 },
            },
          },
        },
      });
    }
  }

  function renderAnalytics(data) {
    const summary = data.summary || {};
    const currency = summary.currency || "ETB";

    // A. Summary KPIs
    setText("kpi-total-expenses", formatMoney(summary.total_expenses, currency));
    setText(
      "kpi-total-sub",
      summary.highest_category_overall
        ? `Top category: ${summary.highest_category_overall}`
        : "No expenses recorded"
    );
    setText("kpi-daily-avg", formatMoney(data.daily_average, currency));
    setText(
      "kpi-active-days",
      `${data.daily_analysis?.active_days_count || 0} active spending day(s)`
    );
    setText("kpi-monthly-spend", formatMoney(summary.current_month_total, currency));

    const momPct = summary.month_over_month_pct;
    setText(
      "kpi-mom-change",
      momPct === null || momPct === undefined
        ? `Prev. month: ${formatMoney(summary.previous_month_total, currency)}`
        : `${momPct >= 0 ? "+" : ""}${momPct.toFixed(1)}% vs. previous month`
    );

    setText("kpi-projected-30", formatMoney(data.projected_30_day, currency));
    setText("kpi-tx-count", String(summary.transaction_count || 0));
    setText(
      "kpi-avg-tx",
      `Avg. ${formatMoney(summary.average_transaction_amount, currency)} / transaction`
    );
    setText("kpi-anomaly-count", String((data.anomalies || []).length));

    // Chart subtitles
    setText(
      "daily-chart-sub",
      `Trend: ${data.daily_analysis?.daily_trend || "insufficient_data"}`
    );
    setText(
      "weekly-chart-sub",
      `Avg. ${formatMoney(data.weekly_analysis?.average_weekly_spending, currency)} / week`
    );
    setText(
      "monthly-chart-sub",
      `Avg. ${formatMoney(data.monthly_analysis?.average_monthly_spending, currency)} / month`
    );

    // B-E. Charts
    renderCharts(data);

    // E. Category cards
    setText(
      "top-category-badge",
      summary.highest_category_overall
        ? `Top: ${summary.highest_category_overall}`
        : "No categories"
    );
    const catGrid = document.getElementById("category-breakdown-grid");
    if (catGrid) {
      catGrid.textContent = "";
      const shares = data.category_shares || [];
      if (shares.length === 0) {
        const p = document.createElement("p");
        p.className = "font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
        p.textContent = "No expenses found for this period.";
        catGrid.appendChild(p);
      } else {
        shares.forEach((item) => {
          const card = document.createElement("div");
          card.className =
            "p-4 rounded border border-light-outline dark:border-dark-outline flex items-center justify-between gap-3";

          const left = document.createElement("div");
          const title = document.createElement("p");
          title.className = "font-body text-body-md font-bold";
          title.textContent = item.category;
          const meta = document.createElement("p");
          meta.className = "font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant";
          meta.textContent = `${item.transaction_count} tx · avg ${formatMoney(item.average_amount, currency)}`;
          left.appendChild(title);
          left.appendChild(meta);

          const right = document.createElement("span");
          right.className =
            "font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums text-right";
          right.textContent = `${formatMoney(item.total, currency)} (${item.percentage.toFixed(1)}%)`;

          card.appendChild(left);
          card.appendChild(right);
          catGrid.appendChild(card);
        });
      }
    }

    // F. Highest expenses
    const highest = data.highest_expenses || {};
    if (highest.today) {
      setText("highest-today-title", `${highest.today.title} (${highest.today.category})`);
      setText("highest-today-meta", formatMoney(highest.today.amount, currency));
    } else {
      setText("highest-today-title", "No expense recorded today");
      setText("highest-today-meta", "—");
    }

    if (highest.this_month) {
      setText(
        "highest-month-title",
        `${highest.this_month.title} (${highest.this_month.category})`
      );
      setText(
        "highest-month-meta",
        `${formatMoney(highest.this_month.amount, currency)} · ${highest.this_month.expense_date}`
      );
    } else {
      setText("highest-month-title", "No expense this month");
      setText("highest-month-meta", "—");
    }

    if (highest.overall) {
      setText(
        "highest-overall-title",
        `${highest.overall.title} (${highest.overall.category} · ${highest.overall.expense_date})`
      );
      setText("highest-overall-meta", formatMoney(highest.overall.amount, currency));
    } else {
      setText("highest-overall-title", "No expenses recorded");
      setText("highest-overall-meta", "—");
    }

    // G. Forecast
    const forecast = data.forecast || {};
    setText("forecast-7d", formatMoney(forecast.next_7_day_forecast, currency));
    setText("forecast-30d", formatMoney(forecast.projected_30_day, currency));
    setText("forecast-next-month", formatMoney(forecast.next_month_forecast, currency));
    setText(
      "forecast-3m",
      forecast.next_3_months_forecast !== null && forecast.next_3_months_forecast !== undefined
        ? formatMoney(forecast.next_3_months_forecast, currency)
        : "Insufficient data"
    );
    setText(
      "forecast-note",
      `${forecast.status_message || ""} ${forecast.assumptions || ""}`.trim()
    );

    // H. Anomaly alerts
    const anomalyList = document.getElementById("anomaly-list");
    if (anomalyList) {
      anomalyList.textContent = "";
      const anomalies = data.anomalies || [];
      if (anomalies.length === 0) {
        const p = document.createElement("p");
        p.className = "font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant";
        p.textContent =
          summary.transaction_count < 3
            ? "At least 3 expenses are required for anomaly detection."
            : "No unusually high expenses detected in this period.";
        anomalyList.appendChild(p);
      } else {
        anomalies.forEach((item) => {
          const box = document.createElement("div");
          box.className =
            "p-3.5 rounded border border-light-outline dark:border-dark-outline bg-light-error-container/40 dark:bg-dark-error-container/30 flex flex-col gap-1";
          const head = document.createElement("div");
          head.className = "flex items-center justify-between gap-2";
          const titleEl = document.createElement("span");
          titleEl.className = "font-body text-body-md font-bold";
          titleEl.textContent = `${item.title} (${item.category})`;
          const amtEl = document.createElement("span");
          amtEl.className = "font-mono text-mono-md text-expense-red tabular-nums";
          amtEl.textContent = formatMoney(item.amount, currency);
          head.appendChild(titleEl);
          head.appendChild(amtEl);

          const meta = document.createElement("span");
          meta.className = "font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant";
          meta.textContent = `${item.expense_date} · ${item.explanation}`;

          box.appendChild(head);
          box.appendChild(meta);
          anomalyList.appendChild(box);
        });
      }
    }

    // I. Financial insights
    const insightsList = document.getElementById("insights-list");
    if (insightsList) {
      insightsList.textContent = "";
      const items = data.insights || [];
      if (items.length === 0) {
        const li = document.createElement("li");
        li.textContent = "No insights available yet.";
        insightsList.appendChild(li);
      } else {
        items.forEach((text) => {
          const li = document.createElement("li");
          li.textContent = text;
          insightsList.appendChild(li);
        });
      }
    }

    // J. Data quality
    const dq = data.data_quality || {};
    setText("dq-total", String(dq.total_records || 0));
    setText("dq-valid", String(dq.valid_records || 0));
    setText("dq-invalid", String(dq.invalid_records || 0));
    setText("dq-duplicates", String(dq.duplicate_records || 0));
    setText(
      "dq-note",
      dq.excluded_records > 0
        ? `${dq.excluded_records} record(s) excluded during validation.`
        : "All retrieved records passed validation."
    );
  }

  async function loadAnalytics() {
    hideBanner();
    const token = getAuthToken();
    if (!token) {
      if (authCard) authCard.classList.remove("hidden");
      if (logoutBtn) logoutBtn.classList.add("hidden");
      return;
    }

    if (authCard) authCard.classList.add("hidden");
    if (logoutBtn) logoutBtn.classList.remove("hidden");
    if (loadingEl) loadingEl.classList.remove("hidden");

    const period = dateRange ? dateRange.value : "all";
    try {
      const data = await fetchJSON(
        `${API_BASE}/analytics?period=${encodeURIComponent(period)}`
      );
      renderAnalytics(data);
    } catch (err) {
      if (err.status === 401) {
        setAuthToken("");
        if (authCard) authCard.classList.remove("hidden");
        if (logoutBtn) logoutBtn.classList.add("hidden");
        showBanner("Session expired or not signed in. Please sign in to view analytics.");
      } else {
        showBanner(err.message || "Failed to load analytics from FastAPI.");
      }
    } finally {
      if (loadingEl) loadingEl.classList.add("hidden");
    }
  }

  if (authModeLoginBtn) {
    authModeLoginBtn.addEventListener("click", () => setAuthMode("login"));
  }
  if (authModeRegisterBtn) {
    authModeRegisterBtn.addEventListener("click", () => setAuthMode("register"));
  }

  if (authForm) {
    authForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      hideBanner();
      const email = authEmailInput ? authEmailInput.value.trim() : "";
      const password = authPasswordInput ? authPasswordInput.value : "";
      const fullName = authFullnameInput ? authFullnameInput.value.trim() : "";

      const endpoint = authMode === "register" ? "/auth/register" : "/auth/login";
      const payload =
        authMode === "register"
          ? { email, full_name: fullName, password }
          : { email, password };

      try {
        const res = await fetchJSON(`${API_BASE}${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res && res.access_token) {
          setAuthToken(res.access_token);
          authForm.reset();
          await loadAnalytics();
        }
      } catch (err) {
        showBanner(err.message || "Authentication failed.");
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      setAuthToken("");
      destroyCharts();
      if (authCard) authCard.classList.remove("hidden");
      logoutBtn.classList.add("hidden");
      showBanner("Signed out.", "success");
    });
  }

  if (dateRange) {
    dateRange.addEventListener("change", loadAnalytics);
  }
  if (refreshBtn) {
    refreshBtn.addEventListener("click", loadAnalytics);
  }

  setAuthMode("login");
  loadAnalytics();
}

/* ==================== SETTINGS PAGE ==================== */
function initSettingsPage() {
  const form = document.getElementById("settings-form");
  const nameInput = document.getElementById("profile-name");
  const emailInput = document.getElementById("profile-email");
  const currencyInput = document.getElementById("pref-currency");
  const darkModeInput = document.getElementById("pref-darkmode");
  const toast = document.getElementById("settings-toast");
  const toastMsg = document.getElementById("settings-toast-msg");
  const exportBtn = document.getElementById("export-btn");
  const exportPreview = document.getElementById("export-preview");
  const exportJson = document.getElementById("export-json");
  const clearBtn = document.getElementById("clear-data-btn");

  function showToast(msg) {
    if (!toast || !toastMsg) return;
    toastMsg.textContent = msg;
    toast.classList.remove("hidden");
    setTimeout(() => toast.classList.add("hidden"), 3500);
  }

  try {
    const s = JSON.parse(localStorage.getItem("expenseTrackerSettings") || "{}");
    if (s.name && nameInput) nameInput.value = s.name;
    if (s.email && emailInput) emailInput.value = s.email;
    if (s.currency && currencyInput) currencyInput.value = s.currency;
    if (s.darkMode && darkModeInput) darkModeInput.checked = true;
  } catch (_) {}

  if (darkModeInput) {
    darkModeInput.addEventListener("change", (e) => {
      document.documentElement.classList.toggle("dark", e.target.checked);
    });
  }

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const payload = {
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        currency: currencyInput.value,
        darkMode: darkModeInput.checked,
      };
      try {
        localStorage.setItem("expenseTrackerSettings", JSON.stringify(payload));
      } catch (_) {}
      showToast("Settings saved successfully.");
    });
  }

  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      let tx = [];
      let budgets = [];
      try {
        tx = JSON.parse(localStorage.getItem("expenseTrackerTransactions") || "[]");
        budgets = JSON.parse(localStorage.getItem("expenseTrackerBudgets") || "[]");
      } catch (_) {}
      if (exportJson) {
        exportJson.value = JSON.stringify(
          { currency: currencyInput.value, transactions: tx, budgets },
          null,
          2
        );
      }
      if (exportPreview) exportPreview.classList.remove("hidden");
      showToast("Data snapshot generated below.");
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      try {
        localStorage.removeItem("expenseTrackerTransactions");
        localStorage.removeItem("expenseTrackerBudgets");
        localStorage.removeItem("expenseTrackerSettings");
      } catch (_) {}
      document.documentElement.classList.remove("dark");
      if (darkModeInput) darkModeInput.checked = false;
      showToast("LocalStorage data cleared.");
    });
  }
}

/* ==================== BOOTSTRAP ==================== */
document.addEventListener("DOMContentLoaded", () => {
  const bannerCloseBtn = document.getElementById("banner-close");
  if (bannerCloseBtn) {
    bannerCloseBtn.addEventListener("click", hideBanner);
  }

  const page = document.body.dataset.page;
  if (page === "dashboard") initDashboardPage();
  if (page === "expenses") initExpensesPage();
  if (page === "income") initIncomePage();
  if (page === "transactions") initTransactionsPage();
  if (page === "budgets") initBudgetsPage();
  if (page === "reports") initReportsPage();
  if (page === "settings") initSettingsPage();
});
