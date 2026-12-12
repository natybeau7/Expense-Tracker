const API_BASE = "http://127.0.0.1:8000/api";

const statusBanner = document.getElementById("status-banner");
const settingsForm = document.getElementById("settings-form");
const profileNameInput = document.getElementById("profile-name");
const profileEmailInput = document.getElementById("profile-email");
const currencySelect = document.getElementById("pref-currency");
const darkModeCheckbox = document.getElementById("pref-darkmode");
const exportBtn = document.getElementById("export-btn");
const exportJsonBox = document.getElementById("export-json");
const clearBtn = document.getElementById("clear-btn");

let statusTimer = null;

function showBanner(message, type = "success") {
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

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("expenseTrackerSettings") || "{}");
    if (saved.name) profileNameInput.value = saved.name;
    if (saved.email) profileEmailInput.value = saved.email;
    if (saved.currency) currencySelect.value = saved.currency;
    if (saved.darkMode) {
      darkModeCheckbox.checked = true;
      document.body.classList.add("dark");
    }
  } catch {
    // Ignore storage errors
  }
}

function handleSaveSettings(event) {
  event.preventDefault();
  const payload = {
    name: profileNameInput.value.trim(),
    email: profileEmailInput.value.trim(),
    currency: currencySelect.value,
    darkMode: darkModeCheckbox.checked,
  };

  try {
    localStorage.setItem("expenseTrackerSettings", JSON.stringify(payload));
    const sessionRaw = localStorage.getItem("expenseTrackerSession");
    if (sessionRaw) {
      const session = JSON.parse(sessionRaw);
      session.name = payload.name || session.name;
      localStorage.setItem("expenseTrackerSession", JSON.stringify(session));
      const navName = document.querySelector(".nav-user-name");
      if (navName) navName.textContent = session.name || session.email;
    }
    document.body.classList.toggle("dark", payload.darkMode);
    showBanner("Settings saved.", "success");
  } catch {
    showBanner("Unable to save settings to localStorage.", "error");
  }
}

async function handleExportJson() {
  exportBtn.disabled = true;
  exportBtn.textContent = "Exporting...";

  try {
    const response = await fetch(`${API_BASE}/expenses`);
    if (!response.ok) {
      throw new Error(`Export failed (${response.status})`);
    }
    const expenses = await response.json();
    const snapshot = {
      exported_at: new Date().toISOString(),
      currency: currencySelect.value,
      expenses,
    };
    exportJsonBox.value = JSON.stringify(snapshot, null, 2);
    exportJsonBox.classList.remove("hidden");
    showBanner("Expenses exported below.", "success");
  } catch {
    showBanner(
      `Unable to reach backend at ${API_BASE}. Make sure FastAPI is running.`,
      "error"
    );
  } finally {
    exportBtn.disabled = false;
    exportBtn.textContent = "Export JSON";
  }
}

function handleClearPreferences() {
  try {
    localStorage.removeItem("expenseTrackerSettings");
  } catch {
    // Ignore storage errors
  }
  settingsForm.reset();
  currencySelect.value = "USD";
  darkModeCheckbox.checked = false;
  document.body.classList.remove("dark");
  exportJsonBox.value = "";
  exportJsonBox.classList.add("hidden");
  showBanner("Local preferences reset.", "success");
}

document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  darkModeCheckbox.addEventListener("change", () => {
    document.body.classList.toggle("dark", darkModeCheckbox.checked);
  });
  settingsForm.addEventListener("submit", handleSaveSettings);
  exportBtn.addEventListener("click", handleExportJson);
  clearBtn.addEventListener("click", handleClearPreferences);
});
