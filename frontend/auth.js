const USERS_STORAGE_KEY = "expenseTrackerUsers";
const SESSION_STORAGE_KEY = "expenseTrackerSession";
const SETTINGS_STORAGE_KEY = "expenseTrackerSettings";

function getRegisteredUsers() {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRegisteredUsers(users) {
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
}

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setSession(user) {
  localStorage.setItem(
    SESSION_STORAGE_KEY,
    JSON.stringify({
      name: user.name,
      email: user.email,
      loggedInAt: new Date().toISOString(),
    })
  );
}

function syncProfileSettings(user) {
  try {
    const existing = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...existing,
        name: user.name,
        email: user.email,
      })
    );
  } catch {
    // Ignore settings sync errors
  }
}

async function hashPassword(password) {
  if (window.crypto && window.crypto.subtle) {
    const encoded = new TextEncoder().encode(password);
    const digest = await window.crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback for non-secure contexts
  return btoa(unescape(encodeURIComponent(password)));
}

function checkPasswordRules(password) {
  return {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
  };
}

function initProtectedPages() {
  const session = getSession();
  if (!session || !session.email) {
    window.location.replace("login.html");
    return;
  }

  const nav = document.querySelector(".main-nav");
  if (!nav) return;

  const userGroup = document.createElement("div");
  userGroup.className = "nav-user-group";

  const userName = document.createElement("span");
  userName.className = "nav-user-name";
  userName.textContent = session.name || session.email;

  const logoutBtn = document.createElement("button");
  logoutBtn.type = "button";
  logoutBtn.className = "btn btn-secondary btn-logout";
  logoutBtn.textContent = "Logout";
  logoutBtn.addEventListener("click", () => {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    window.location.replace("login.html");
  });

  userGroup.appendChild(userName);
  userGroup.appendChild(logoutBtn);
  nav.appendChild(userGroup);
}

function initLoginPage() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
    if (saved.darkMode) {
      document.body.classList.add("dark");
    }
  } catch {
    // Ignore theme errors
  }

  if (getSession()) {
    window.location.replace("index.html");
    return;
  }

  const headingEl = document.getElementById("auth-heading");
  const subtitleEl = document.getElementById("auth-subtitle");
  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const banner = document.getElementById("auth-banner");
  const form = document.getElementById("auth-form");
  const nameField = document.getElementById("name-field");
  const nameInput = document.getElementById("auth-name");
  const emailInput = document.getElementById("auth-email");
  const passwordInput = document.getElementById("auth-password");
  const rulesList = document.getElementById("password-rules");
  const ruleLength = document.getElementById("rule-length");
  const ruleUpper = document.getElementById("rule-upper");
  const ruleLower = document.getElementById("rule-lower");
  const ruleNumber = document.getElementById("rule-number");
  const confirmField = document.getElementById("confirm-field");
  const confirmInput = document.getElementById("auth-confirm-password");
  const submitBtn = document.getElementById("auth-submit-btn");

  let mode = getRegisteredUsers().length === 0 ? "register" : "login";
  const urlMode = new URLSearchParams(window.location.search).get("mode");
  if (urlMode === "register" || urlMode === "login") {
    mode = urlMode;
  }

  function showAuthBanner(message, type = "error") {
    banner.textContent = message;
    banner.className = `banner ${type}`;
  }

  function hideAuthBanner() {
    banner.textContent = "";
    banner.className = "banner hidden";
  }

  function updatePasswordRulesUI() {
    const checks = checkPasswordRules(passwordInput.value);
    ruleLength.classList.toggle("valid", checks.length);
    ruleUpper.classList.toggle("valid", checks.upper);
    ruleLower.classList.toggle("valid", checks.lower);
    ruleNumber.classList.toggle("valid", checks.number);
    return checks.length && checks.upper && checks.lower && checks.number;
  }

  function setMode(nextMode) {
    mode = nextMode;
    hideAuthBanner();
    const isRegister = mode === "register";

    tabLogin.classList.toggle("active", !isRegister);
    tabLogin.setAttribute("aria-selected", String(!isRegister));
    tabRegister.classList.toggle("active", isRegister);
    tabRegister.setAttribute("aria-selected", String(isRegister));

    nameField.classList.toggle("hidden", !isRegister);
    rulesList.classList.toggle("hidden", !isRegister);
    confirmField.classList.toggle("hidden", !isRegister);

    nameInput.required = isRegister;
    confirmInput.required = isRegister;
    passwordInput.autocomplete = isRegister ? "new-password" : "current-password";

    if (isRegister) {
      headingEl.textContent = "Create Your Account";
      subtitleEl.textContent =
        getRegisteredUsers().length === 0
          ? "First-time setup: verify your password and save your registration."
          : "Register a new account with password verification.";
      submitBtn.textContent = "Verify & Register";
      updatePasswordRulesUI();
    } else {
      headingEl.textContent = "Sign In";
      subtitleEl.textContent = "Enter your registered email and password.";
      submitBtn.textContent = "Sign In";
    }
  }

  document.querySelectorAll(".toggle-pw-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.target);
      if (!target) return;
      const show = target.type === "password";
      target.type = show ? "text" : "password";
      btn.textContent = show ? "Hide" : "Show";
    });
  });

  tabLogin.addEventListener("click", () => setMode("login"));
  tabRegister.addEventListener("click", () => setMode("register"));
  passwordInput.addEventListener("input", () => {
    if (mode === "register") updatePasswordRulesUI();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideAuthBanner();

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || !password) {
      showAuthBanner("Please enter your email and password.");
      return;
    }

    const users = getRegisteredUsers();

    if (mode === "register") {
      const name = nameInput.value.trim();
      const confirmPassword = confirmInput.value;

      if (!name) {
        showAuthBanner("Please enter your full name.");
        return;
      }

      if (!updatePasswordRulesUI()) {
        showAuthBanner("Password does not meet all verification requirements.");
        return;
      }

      if (password !== confirmPassword) {
        showAuthBanner("Passwords do not match. Please verify and try again.");
        return;
      }

      if (users.some((u) => u.email === email)) {
        showAuthBanner("An account with this email already exists. Please sign in.");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";

      try {
        const passwordHash = await hashPassword(password);
        const newUser = {
          name,
          email,
          passwordHash,
          createdAt: new Date().toISOString(),
        };
        users.push(newUser);
        saveRegisteredUsers(users);
        syncProfileSettings(newUser);
        setSession(newUser);
        window.location.replace("index.html");
      } catch {
        showAuthBanner("Unable to save registration. Please try again.");
        submitBtn.disabled = false;
        submitBtn.textContent = "Verify & Register";
      }
      return;
    }

    // Login mode
    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in...";

    try {
      const passwordHash = await hashPassword(password);
      const matched = users.find(
        (u) => u.email === email && u.passwordHash === passwordHash
      );

      if (!matched) {
        showAuthBanner("Invalid email or password.");
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign In";
        return;
      }

      setSession(matched);
      window.location.replace("index.html");
    } catch {
      showAuthBanner("Sign in failed. Please try again.");
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In";
    }
  });

  setMode(mode);
}

// Redirect unauthenticated users immediately before page scripts fetch API data
if (!window.location.pathname.endsWith("login.html") && !getSession()?.email) {
  window.location.replace("login.html");
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("auth-form")) {
    initLoginPage();
  } else {
    initProtectedPages();
  }
});
