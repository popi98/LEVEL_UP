// ==========================================
// LEVEL UP — FRONTEND + SUPABASE API
// ==========================================

const API_BASE = "https://level-up-api-wotb.onrender.com";

const tg = window.Telegram?.WebApp;

const state = {
  user: null,
  goals: [],
  habits: [],
  progress: null,
  loading: false
};

let toastTimer;

const $ = (id) => document.getElementById(id);


// ==========================================
// ТЕМЫ ОФОРМЛЕНИЯ
// ==========================================

const THEME_STORAGE_KEY = "levelup_theme";

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);

    if (["dark", "light", "auto"].includes(saved)) {
      return saved;
    }
  } catch (error) {
    console.warn("Не удалось прочитать настройки темы:", error);
  }

  return "dark";
}

let currentTheme = getSavedTheme();

function getEffectiveTheme() {
  if (currentTheme === "auto") {
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }

  return currentTheme;
}

function updateTelegramTheme() {
  if (!tg) return;

  const effectiveTheme = getEffectiveTheme();

  const background = effectiveTheme === "dark"
    ? "#090d0a"
    : "#f1f5f0";

  try {
    tg.setHeaderColor(background);
    tg.setBackgroundColor(background);
  } catch (error) {
    console.warn("Не удалось обновить тему Telegram:", error);
  }
}

function applyTheme() {
  const effectiveTheme = getEffectiveTheme();

  document.documentElement.dataset.theme = effectiveTheme;

  const icon = $("theme-icon");

  if (icon) {
    icon.textContent =
      currentTheme === "dark" ? "◑" :
      currentTheme === "light" ? "☀" : "◐";
  }

  document.querySelectorAll("[data-theme-choice]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.themeChoice === currentTheme
    );
  });

  updateTelegramTheme();
}

function setTheme(theme) {
  if (!["dark", "light", "auto"].includes(theme)) {
    return;
  }

  currentTheme = theme;

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    console.warn("Не удалось сохранить тему:", error);
  }

  applyTheme();

  const names = {
    dark: "Тёмная тема включена",
    light: "Светлая тема включена",
    auto: "Автоматическая тема включена"
  };

  showToast(names[theme]);
}

document.querySelectorAll("[data-theme-choice]").forEach(button => {
  button.addEventListener("click", () => {
    setTheme(button.dataset.themeChoice);
  });
});

$("theme-cycle")?.addEventListener("click", () => {
  const themes = ["dark", "light", "auto"];

  const currentIndex = themes.indexOf(currentTheme);
  const nextTheme = themes[(currentIndex + 1) % themes.length];

  setTheme(nextTheme);
});

const colorSchemeQuery = window.matchMedia("(prefers-color-scheme: light)");

colorSchemeQuery.addEventListener?.("change", () => {
  if (currentTheme === "auto") {
    applyTheme();
  }
});

applyTheme();


// ==========================================
// TELEGRAM
// ==========================================

if (tg) {
  tg.ready();
  tg.expand();
  updateTelegramTheme();
}


// ==========================================
// УВЕДОМЛЕНИЯ
// ==========================================

function showToast(message) {
  const toast = $("toast");

  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}


// ==========================================
// ЗАПРОСЫ К API
// ==========================================

async function apiRequest(path, options = {}) {
  const initData = tg?.initData;

  if (!initData) {
    throw new Error(
      "Открой LEVEL UP через Telegram, чтобы авторизоваться."
    );
  }

  const headers = {
    "Content-Type": "application/json",
    "X-Telegram-Init-Data": initData,
    ...options.headers
  };

  let response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers
    });
  } catch (error) {
    throw new Error(
      "Не удалось связаться с сервером. Проверь интернет и попробуй ещё раз."
    );
  }

  let data = null;

  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.detail ||
      `Ошибка сервера: ${response.status}`;

    if (response.status === 401) {
      throw new Error(
        "Авторизация Telegram не прошла. Закрой Mini App и открой его заново."
      );
    }

    throw new Error(message);
  }

  return data;
}


// ==========================================
// БЕЗОПАСНОЕ ОТОБРАЖЕНИЕ ТЕКСТА
// ==========================================

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}


// ==========================================
// ПОЛЬЗОВАТЕЛЬ
// ==========================================

function setupUser(user) {
  state.user = user;

  const name = user?.first_name || "Пользователь";
  const firstLetter = name.trim().charAt(0).toUpperCase() || "U";

  $("welcome-name").textContent =
    `Привет, ${name}. Сегодня — ещё один шанс стать сильнее.`;

  $("profile-name").textContent = name;
  $("avatar").textContent = firstLetter;
  $("profile-avatar").textContent = firstLetter;
}


// ==========================================
// ДАТА
// ==========================================

function setupDate() {
  const now = new Date();

  $("date-chip").textContent = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short"
  }).format(now);

  $("today-label").textContent =
    new Intl.DateTimeFormat("ru-RU", {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(now).toUpperCase();
}


// ==========================================
// XP — ПОКА НЕ ПОДКЛЮЧЁН К БАЗЕ
// ==========================================

function updateXP() {
  $("level-number").textContent = "—";
  $("xp-total").textContent = "—";
  $("xp-current").textContent = "Система опыта";
  $("xp-next").textContent = "Скоро появится";
  $("xp-progress").style.width = "0%";

  const profileXP = $("profile-xp");

  if (profileXP) {
    profileXP.textContent = "—";
  }
}


// ==========================================
// ЗАГРУЗКА ДАННЫХ
// ==========================================

async function loadData() {
  if (state.loading) return;

  state.loading = true;

  try {
    const [user, goals, habits, progress] = await Promise.all([
      apiRequest("/api/me"),
      apiRequest("/api/goals"),
      apiRequest("/api/habits"),
      apiRequest("/api/progress")
    ]);

    state.user = user;

    state.goals = goals.map(goal => ({
      id: goal.id,
      title: goal.title,
      done: Boolean(goal.completed)
    }));

    state.habits = habits.map(habit => ({
      id: habit.id,
      title: habit.title,
      done: Boolean(habit.completed_today),
      streak: Number(habit.streak || 0)
    }));

    state.progress = progress;

    setupUser(user);
    renderGoals();
    renderHabits();
    updateXP();

  } catch (error) {
    console.error("Ошибка загрузки LEVEL UP:", error);
    showToast(error.message || "Не удалось загрузить данные.");
  } finally {
    state.loading = false;
  }
}


// ==========================================
// ЦЕЛИ
// ==========================================

function renderGoals() {
  const container = $("goals-list");

  $("goal-total").textContent =
    `${state.goals.length} целей`;

  if (!state.goals.length) {
    container.innerHTML = `
      <div class="task-item">
        <div class="task-info">
          <strong>Пока нет целей</strong>
          <small>Добавь свою первую цель ниже.</small>
        </div>
      </div>
    `;
  } else {
    container.innerHTML = state.goals.map(goal => `
      <div class="task-item ${goal.done ? "completed" : ""}">
        <button
          class="task-check ${goal.done ? "done" : ""}"
          data-action="goal-toggle"
          data-id="${escapeHTML(goal.id)}"
          aria-label="${goal.done ? "Отменить выполнение" : "Выполнить цель"}"
        >
          ${goal.done ? "✓" : ""}
        </button>

        <div class="task-info">
          <strong>${escapeHTML(goal.title)}</strong>
          <small>${goal.done ? "Цель выполнена" : "В процессе"}</small>
        </div>

        <button
          class="delete-button"
          data-action="goal-edit"
          data-id="${escapeHTML(goal.id)}"
          aria-label="Изменить цель"
        >✎</button>

        <button
          class="delete-button"
          data-action="goal-delete"
          data-id="${escapeHTML(goal.id)}"
          aria-label="Удалить цель"
        >×</button>
      </div>
    `).join("");
  }

  updateStats();
}


// ==========================================
// ПРИВЫЧКИ
// ==========================================

function renderHabits() {
  const container = $("habits-list");
  const homeContainer = $("home-habits");

  const habitMarkup = (habit, compact = false) => `
    <div class="task-item ${habit.done ? "completed" : ""}">
      <button
        class="task-check ${habit.done ? "done" : ""}"
        data-action="habit-toggle"
        data-id="${escapeHTML(habit.id)}"
        ${habit.done ? "disabled" : ""}
        aria-label="Отметить выполнение"
      >
        ${habit.done ? "✓" : ""}
      </button>

      <div class="task-info">
        <strong>${escapeHTML(habit.title)}</strong>
        <small>
          ${habit.done
            ? "Выполнено сегодня"
            : `🔥 Серия: ${habit.streak} дн.`}
        </small>
      </div>

      ${compact ? "" : `
        <span class="task-meta">
          ${habit.done ? "DONE" : "ВЫПОЛНИТЬ"}
        </span>

        <button
          class="delete-button"
          data-action="habit-delete"
          data-id="${escapeHTML(habit.id)}"
          aria-label="Удалить привычку"
        >×</button>
      `}
    </div>
  `;

  if (!state.habits.length) {
    container.innerHTML = `
      <div class="task-item">
        <div class="task-info">
          <strong>Пока нет привычек</strong>
          <small>Добавь первое ежедневное действие.</small>
        </div>
      </div>
    `;

    homeContainer.innerHTML = `
      <div class="task-item">
        <div class="task-info">
          <strong>Добавь первую привычку</strong>
        </div>
      </div>
    `;
  } else {
    container.innerHTML =
      state.habits.map(habit => habitMarkup(habit)).join("");

    homeContainer.innerHTML =
      state.habits.slice(0, 3)
        .map(habit => habitMarkup(habit, true))
        .join("");
  }

  updateStats();
}


// ==========================================
// СТАТИСТИКА
// ==========================================

function updateStats() {
  const completedGoals =
    state.goals.filter(goal => goal.done).length;

  const completedHabits =
    state.habits.filter(habit => habit.done).length;

  $("goals-count").textContent =
    `${completedGoals}/${state.goals.length}`;

  $("habits-count").textContent =
    `${completedHabits}/${state.habits.length}`;

  $("habit-done-big").textContent = completedHabits;
  $("habit-total-big").textContent = state.habits.length;

  const goalPercent = state.goals.length
    ? completedGoals / state.goals.length
    : 0;

  const habitPercent = state.habits.length
    ? completedHabits / state.habits.length
    : 0;

  const productivity = Math.round(
    ((goalPercent + habitPercent) / 2) * 100
  );

  $("week-count").textContent = `${productivity}%`;
}


// ==========================================
// ПЕРЕКЛЮЧЕНИЕ СТРАНИЦ
// ==========================================

function switchPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle(
      "active",
      page.id === `page-${pageName}`
    );
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageName
    );
  });

  if (tg?.HapticFeedback) {
    tg.HapticFeedback.selectionChanged();
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    switchPage(button.dataset.page);
  });
});


// ==========================================
// ДОБАВЛЕНИЕ ЦЕЛИ
// ==========================================

$("goal-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const input = $("goal-input");
  const title = input.value.trim();

  if (!title) return;

  try {
    const goal = await apiRequest("/api/goals", {
      method: "POST",
      body: JSON.stringify({ title })
    });

    state.goals.unshift({
      id: goal.id,
      title: goal.title,
      done: Boolean(goal.completed)
    });

    input.value = "";

    renderGoals();
    showToast("Новая цель сохранена!");

  } catch (error) {
    showToast(error.message);
  }
});


// ==========================================
// ДОБАВЛЕНИЕ ПРИВЫЧКИ
// ==========================================

$("habit-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const input = $("habit-input");
  const title = input.value.trim();

  if (!title) return;

  try {
    const habit = await apiRequest("/api/habits", {
      method: "POST",
      body: JSON.stringify({ title })
    });

    state.habits.unshift({
      id: habit.id,
      title: habit.title,
      done: false,
      streak: 0
    });

    input.value = "";

    renderHabits();
    showToast("Новая привычка сохранена!");

  } catch (error) {
    showToast(error.message);
  }
});


// ==========================================
// ДЕЙСТВИЯ С ЦЕЛЯМИ И ПРИВЫЧКАМИ
// ==========================================

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");

  if (!button || button.disabled) return;

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  button.disabled = true;

  try {

    // ВЫПОЛНЕНИЕ / ОТМЕНА ЦЕЛИ

    if (action === "goal-toggle") {
      const goal = state.goals.find(item => item.id === id);

      if (!goal) return;

      const updated = await apiRequest(`/api/goals/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          completed: !goal.done
        })
      });

      goal.done = Boolean(updated.completed);

      renderGoals();

      showToast(
        goal.done
          ? "Цель выполнена!"
          : "Выполнение отменено"
      );
    }


    // ИЗМЕНЕНИЕ НАЗВАНИЯ ЦЕЛИ

    if (action === "goal-edit") {
      const goal = state.goals.find(item => item.id === id);

      if (!goal) return;

      const newTitle = window.prompt(
        "Новое название цели:",
        goal.title
      );

      if (newTitle === null) return;

      const title = newTitle.trim();

      if (!title) {
        showToast("Название не может быть пустым");
        return;
      }

      const updated = await apiRequest(`/api/goals/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ title })
      });

      goal.title = updated.title;

      renderGoals();
      showToast("Название цели изменено");
    }


    // УДАЛЕНИЕ ЦЕЛИ

    if (action === "goal-delete") {
      const confirmed = window.confirm(
        "Удалить эту цель?"
      );

      if (!confirmed) return;

      await apiRequest(`/api/goals/${id}`, {
        method: "DELETE"
      });

      state.goals = state.goals.filter(item => item.id !== id);

      renderGoals();
      showToast("Цель удалена");
    }


    // ВЫПОЛНЕНИЕ ПРИВЫЧКИ

    if (action === "habit-toggle") {
      const habit = state.habits.find(item => item.id === id);

      if (!habit || habit.done) return;

      const result = await apiRequest(
        `/api/habits/${id}/complete`,
        { method: "POST" }
      );

      habit.done = true;
      habit.streak = Number(result.streak || 0);

      renderHabits();
      showToast("Привычка выполнена! Отличная работа.");
    }


    // УДАЛЕНИЕ ПРИВЫЧКИ

    if (action === "habit-delete") {
      const confirmed = window.confirm(
        "Удалить эту привычку?"
      );

      if (!confirmed) return;

      await apiRequest(`/api/habits/${id}`, {
        method: "DELETE"
      });

      state.habits = state.habits.filter(item => item.id !== id);

      renderHabits();
      showToast("Привычка удалена");
    }

    if (tg?.HapticFeedback) {
      tg.HapticFeedback.impactOccurred("light");
    }

  } catch (error) {
    showToast(error.message || "Не удалось выполнить действие");
  } finally {
    button.disabled = false;
  }
});


// ==========================================
// ЗАПУСК
// ==========================================

async function init() {
  setupDate();
  updateXP();

  const params = new URLSearchParams(window.location.search);
  const startPage = params.get("page");

  if (["home", "goals", "habits", "profile"].includes(startPage)) {
    switchPage(startPage);
  }

  await loadData();
}

init();
