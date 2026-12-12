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

async function fetchJSON(url, options = {}) {
  const response = await fetch(url, options);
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
    throw new Error(detail);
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
  const repIncome = document.getElementById("rep-income");
  const repExpense = document.getElementById("rep-expense");
  const repNet = document.getElementById("rep-net");

  const PERIOD_DATA = {
    "6m": {
      labels: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      inc: [58000, 61000, 59500, 64000, 63200, 68500],
      exp: [31200, 34800, 30500, 36100, 32900, 34280],
      sumInc: "ETB 374,200.00",
      sumExp: "ETB 199,780.00",
      sumNet: "+ETB 174,420.00",
    },
    "3m": {
      labels: ["Oct", "Nov", "Dec"],
      inc: [64000, 63200, 68500],
      exp: [36100, 32900, 34280],
      sumInc: "ETB 195,700.00",
      sumExp: "ETB 103,280.00",
      sumNet: "+ETB 92,420.00",
    },
    "30d": {
      labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
      inc: [48000, 14500, 6000, 0],
      exp: [19420, 5930, 4800, 4130],
      sumInc: "ETB 68,500.00",
      sumExp: "ETB 34,280.00",
      sumNet: "+ETB 34,220.00",
    },
    ytd: {
      labels: ["Q1", "Q2", "Q3", "Q4"],
      inc: [165000, 174000, 178500, 195700],
      exp: [92400, 96800, 96500, 103280],
      sumInc: "ETB 713,200.00",
      sumExp: "ETB 388,980.00",
      sumNet: "+ETB 324,220.00",
    },
  };

  let compChart = null;
  let monthChart = null;

  function renderReports(period) {
    const d = PERIOD_DATA[period] || PERIOD_DATA["6m"];
    if (repIncome) repIncome.textContent = d.sumInc;
    if (repExpense) repExpense.textContent = d.sumExp;
    if (repNet) repNet.textContent = d.sumNet;

    if (typeof Chart === "undefined") return;
    const isDark = document.documentElement.classList.contains("dark");
    const gridColor = isDark ? "#1E293B" : "#E2E8F0";
    const tickColor = isDark ? "#94A3B8" : "#64748B";

    if (compChart) compChart.destroy();
    if (monthChart) monthChart.destroy();

    const compCanvas = document.getElementById("repComparisonChart");
    if (compCanvas) {
      compChart = new Chart(compCanvas, {
        type: "bar",
        data: {
          labels: d.labels,
          datasets: [
            { label: "Income", data: d.inc, backgroundColor: "#16A34A", borderRadius: 6 },
            { label: "Expenses", data: d.exp, backgroundColor: "#DC2626", borderRadius: 6 },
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

    const monthCanvas = document.getElementById("repMonthlyChart");
    if (monthCanvas) {
      monthChart = new Chart(monthCanvas, {
        type: "line",
        data: {
          labels: d.labels,
          datasets: [
            {
              label: "Expenses (ETB)",
              data: d.exp,
              borderColor: "#DC2626",
              backgroundColor: "rgba(220, 38, 38, 0.08)",
              fill: true,
              tension: 0.35,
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

  renderReports("6m");

  if (typeof Chart !== "undefined") {
    const catCanvas = document.getElementById("repCategoryChart");
    const tickColor = document.documentElement.classList.contains("dark")
      ? "#94A3B8"
      : "#64748B";
    if (catCanvas) {
      new Chart(catCanvas, {
        type: "doughnut",
        data: {
          labels: ["Housing", "Groceries", "Dining", "Transport", "Utilities", "Other"],
          datasets: [
            {
              data: [42, 18, 14, 11, 8, 7],
              backgroundColor: [
                "#166534",
                "#16A34A",
                "#DC2626",
                "#D97706",
                "#64748B",
                "#94A3B8",
              ],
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

  if (dateRange) {
    dateRange.addEventListener("change", (e) => renderReports(e.target.value));
  }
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
