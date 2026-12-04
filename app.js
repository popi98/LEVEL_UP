
// ==========================================
// LEVEL UP — FRONTEND
// ==========================================

const API_BASE = "https://level-up-api-wotb.onrender.com";
const tg = window.Telegram?.WebApp;

const state = {
  user: null,
  goals: [],
  habits: [],
  tasks: [],
  progress: null,
  loading: false
};

let toastTimer;

const $ = (id) => document.getElementById(id);


// ==========================================
// ТЕМЫ ОФОРМЛЕНИЯ
// ==========================================

const THEME_STORAGE_KEY = "levelup_theme";
const THEMES = ["green", "blue", "red"];

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (THEMES.includes(saved)) return saved;
  } catch (error) {
    console.warn("Не удалось прочитать тему:", error);
  }

  return "green";
}

let currentTheme = getSavedTheme();

function updateTelegramTheme() {
  if (!tg) return;

  const backgrounds = {
    green: "#090f0b",
    blue: "#090e18",
    red: "#160b10"
  };

  try {
    tg.setHeaderColor(backgrounds[currentTheme]);
    tg.setBackgroundColor(backgrounds[currentTheme]);
  } catch (error) {
    console.warn("Не удалось обновить тему Telegram:", error);
  }
}

function applyTheme() {
  document.documentElement.dataset.theme = currentTheme;

  const icon = $("theme-icon");

  if (icon) {
    const icons = {
      green: "🟢",
      blue: "🔵",
      red: "🔴"
    };

    icon.textContent = icons[currentTheme];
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
  if (!THEMES.includes(theme)) return;

  currentTheme = theme;

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    console.warn("Не удалось сохранить тему:", error);
  }

  applyTheme();

  const names = {
    green: "Зелёная тема включена",
    blue: "Синяя тема включена",
    red: "Красная тема включена"
  };

  showToast(names[theme]);
}

document.querySelectorAll("[data-theme-choice]").forEach(button => {
  button.addEventListener("click", () => {
    setTheme(button.dataset.themeChoice);
  });
});

$("theme-cycle")?.addEventListener("click", () => {
  const index = THEMES.indexOf(currentTheme);
  setTheme(THEMES[(index + 1) % THEMES.length]);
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
      "Не удалось связаться с сервером. Проверь интернет."
    );
  }

  let data = null;

  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  if (!response.ok) {
    const message = data?.detail || `Ошибка сервера: ${response.status}`;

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
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}


// ==========================================
// ПОЛЬЗОВАТЕЛЬ И ПРИВЕТСТВИЕ
// ==========================================

function getGreeting() {
  const hour = Number(
    new Intl.DateTimeFormat("ru-RU", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Asia/Irkutsk"
    }).format(new Date())
  );

  if (hour >= 5 && hour < 12) return "Доброе утро";
  if (hour >= 12 && hour < 18) return "Добрый день";
  if (hour >= 18 && hour < 23) return "Добрый вечер";

  return "Доброй ночи";
}

function setupUser(user) {
  state.user = user;

  const name = user?.first_name || "Пользователь";
  const firstLetter = name.trim().charAt(0).toUpperCase() || "U";

  const welcome = $("welcome-name");

  if (welcome) {
    welcome.textContent =
      `${getGreeting()}, ${name}! Сегодня — ещё один шанс стать сильнее.`;
  }

  if ($("profile-name")) {
    $("profile-name").textContent = name;
  }

  if ($("avatar")) {
    $("avatar").textContent = firstLetter;
  }

  if ($("profile-avatar")) {
    $("profile-avatar").textContent = firstLetter;
  }
}


// ==========================================
// ДАТА
// ==========================================

function setupDate() {
  const now = new Date();

  const dateOptions = {
    timeZone: "Asia/Irkutsk"
  };

  if ($("date-chip")) {
    $("date-chip").textContent = new Intl.DateTimeFormat("ru-RU", {
      ...dateOptions,
      day: "numeric",
      month: "short"
    }).format(now);
  }

  if ($("today-label")) {
    $("today-label").textContent =
      new Intl.DateTimeFormat("ru-RU", {
        ...dateOptions,
        weekday: "long",
        day: "numeric",
        month: "long"
      }).format(now).toUpperCase();
  }
}

function formatTaskDate(value) {
  if (!value) return "Без срока";

  const taskDate = new Date(`${value}T12:00:00`);

  if (Number.isNaN(taskDate.getTime())) return "Дата не указана";

  return taskDate.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long"
  });
}

function getTaskDateStatus(value, completed) {
  if (completed) return "Выполнено";
  if (!value) return "Без срока";

  const today = new Date(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Irkutsk"
    }).format(new Date()) + "T00:00:00"
  );

  const taskDate = new Date(`${value}T00:00:00`);
  const difference = Math.round(
    (taskDate - today) / 86400000
  );

  if (difference < 0) return "Просрочено";
  if (difference === 0) return "Сегодня";
  if (difference === 1) return "Завтра";

  return formatTaskDate(value);
}


// ==========================================
// XP — ПОКА НЕ ПОДКЛЮЧЁН К БАЗЕ
// ==========================================

function updateXP() {
  if ($("level-number")) $("level-number").textContent = "—";
  if ($("xp-total")) $("xp-total").textContent = "—";
  if ($("xp-current")) $("xp-current").textContent = "Система опыта";
  if ($("xp-next")) $("xp-next").textContent = "Скоро появится";
  if ($("xp-progress")) $("xp-progress").style.width = "0%";
  if ($("profile-xp")) $("profile-xp").textContent = "—";
}


// ==========================================
// ЗАГРУЗКА ДАННЫХ
// ==========================================

async function loadData() {
  if (state.loading) return;

  state.loading = true;

  try {
    const [user, goals, habits, tasks, progress] = await Promise.all([
      apiRequest("/api/me"),
      apiRequest("/api/goals"),
      apiRequest("/api/habits"),
      apiRequest("/api/tasks"),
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

    state.tasks = tasks.map(task => ({
      id: task.id,
      title: task.title,
      due_date: task.due_date,
      done: Boolean(task.completed)
    }));

    state.progress = progress;

    setupUser(user);
    renderGoals();
    renderHabits();
    renderTasks();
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
  if (!container) return;

  if ($("goal-total")) {
    $("goal-total").textContent = `${state.goals.length} целей`;
  }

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
        >${goal.done ? "✓" : ""}</button>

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
      >${habit.done ? "✓" : ""}</button>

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

  if (container) {
    if (!state.habits.length) {
      container.innerHTML = `
        <div class="task-item">
          <div class="task-info">
            <strong>Пока нет привычек</strong>
            <small>Добавь первое ежедневное действие.</small>
          </div>
        </div>
      `;
    } else {
      container.innerHTML =
        state.habits.map(habit => habitMarkup(habit)).join("");
    }
  }

  if (homeContainer) {
    if (!state.habits.length) {
      homeContainer.innerHTML = `
        <div class="task-item">
          <div class="task-info">
            <strong>Добавь первую привычку</strong>
          </div>
        </div>
      `;
    } else {
      homeContainer.innerHTML =
        state.habits.slice(0, 3)
          .map(habit => habitMarkup(habit, true))
          .join("");
    }
  }

  updateStats();
}


// ==========================================
// ЗАДАЧИ
// ==========================================

function taskMarkup(task, compact = false) {
  const status = getTaskDateStatus(task.due_date, task.done);

  return `
    <div class="task-item ${task.done ? "completed" : ""} task-entry">
      <button
        class="task-check ${task.done ? "done" : ""}"
        data-action="task-toggle"
        data-id="${escapeHTML(task.id)}"
        aria-label="${task.done ? "Отменить выполнение" : "Выполнить задачу"}"
      >${task.done ? "✓" : ""}</button>

      <div class="task-info">
        <strong>${escapeHTML(task.title)}</strong>
        <small class="task-due ${status === "Просрочено" ? "overdue" : ""}">
          ${escapeHTML(status)}
          ${task.due_date && !task.done
            ? ` · ${escapeHTML(formatTaskDate(task.due_date))}`
            : ""}
        </small>
      </div>

      ${compact ? "" : `
        <button
          class="delete-button"
          data-action="task-edit"
          data-id="${escapeHTML(task.id)}"
          aria-label="Изменить задачу"
        >✎</button>

        <button
          class="delete-button"
          data-action="task-delete"
          data-id="${escapeHTML(task.id)}"
          aria-label="Удалить задачу"
        >×</button>
      `}
    </div>
  `;
}

function renderTasks() {
  const container = $("tasks-list");
  const homeContainer = $("home-tasks");

  const activeTasks = state.tasks.filter(task => !task.done);
  const completedTasks = state.tasks.filter(task => task.done);

  const sortedTasks = [
    ...activeTasks,
    ...completedTasks
  ];

  if ($("task-total")) {
    $("task-total").textContent = `${state.tasks.length} задач`;
  }

  if (container) {
    if (!sortedTasks.length) {
      container.innerHTML = `
        <div class="task-item">
          <div class="task-info">
            <strong>Пока нет задач</strong>
            <small>Добавь первое дело, которое нужно выполнить.</small>
          </div>
        </div>
      `;
    } else {
      container.innerHTML = sortedTasks
        .map(task => taskMarkup(task))
        .join("");
    }
  }

  if (homeContainer) {
    if (!activeTasks.length) {
      homeContainer.innerHTML = `
        <div class="task-item">
          <div class="task-info">
            <strong>Все задачи выполнены!</strong>
            <small>Отличная работа. Можно двигаться дальше.</small>
          </div>
        </div>
      `;
    } else {
      homeContainer.innerHTML = activeTasks
        .slice(0, 3)
        .map(task => taskMarkup(task, true))
        .join("");
    }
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

  if ($("goals-count")) {
    $("goals-count").textContent =
      `${completedGoals}/${state.goals.length}`;
  }

  if ($("habits-count")) {
    $("habits-count").textContent =
      `${completedHabits}/${state.habits.length}`;
  }

  if ($("habit-done-big")) {
    $("habit-done-big").textContent = completedHabits;
  }

  if ($("habit-total-big")) {
    $("habit-total-big").textContent = state.habits.length;
  }

  const goalPercent = state.goals.length
    ? completedGoals / state.goals.length
    : 0;

  const habitPercent = state.habits.length
    ? completedHabits / state.habits.length
    : 0;

  const productivity = Math.round(
    ((goalPercent + habitPercent) / 2) * 100
  );

  if ($("week-count")) {
    $("week-count").textContent = `${productivity}%`;
  }

  if ($("streak-count")) {
    const maxStreak = state.habits.reduce(
      (max, habit) => Math.max(max, habit.streak || 0),
      0
    );

    $("streak-count").textContent = maxStreak
      ? `${maxStreak} дн.`
      : "0";
  }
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

$("goal-form")?.addEventListener("submit", async event => {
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

$("habit-form")?.addEventListener("submit", async event => {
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
// ДОБАВЛЕНИЕ ЗАДАЧИ
// ==========================================

$("task-form")?.addEventListener("submit", async event => {
  event.preventDefault();

  const input = $("task-input");
  const dateInput = $("task-date");

  const title = input?.value.trim();
  const dueDate = dateInput?.value || null;

  if (!title) return;

  try {
    const task = await apiRequest("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        title,
        due_date: dueDate
      })
    });

    state.tasks.push({
      id: task.id,
      title: task.title,
      due_date: task.due_date,
      done: Boolean(task.completed)
    });

    input.value = "";
    if (dateInput) dateInput.value = "";

    renderTasks();
    showToast("Задача сохранена!");

  } catch (error) {
    showToast(error.message);
  }
});


// ==========================================
// ДЕЙСТВИЯ С ЦЕЛЯМИ, ПРИВЫЧКАМИ И ЗАДАЧАМИ
// ==========================================

document.addEventListener("click", async event => {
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
      showToast(goal.done ? "Цель выполнена!" : "Выполнение отменено");
    }


    // ИЗМЕНЕНИЕ ЦЕЛИ

    if (action === "goal-edit") {
      const goal = state.goals.find(item => item.id === id);
      if (!goal) return;

      const newTitle = window.prompt("Новое название цели:", goal.title);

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
      if (!window.confirm("Удалить эту цель?")) return;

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
      if (!window.confirm("Удалить эту привычку?")) return;

      await apiRequest(`/api/habits/${id}`, {
        method: "DELETE"
      });

      state.habits = state.habits.filter(item => item.id !== id);

      renderHabits();
      showToast("Привычка удалена");
    }


    // ВЫПОЛНЕНИЕ / ОТМЕНА ЗАДАЧИ

    if (action === "task-toggle") {
      const task = state.tasks.find(item => item.id === id);
      if (!task) return;

      const updated = await apiRequest(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          completed: !task.done
        })
      });

      task.done = Boolean(updated.completed);

      renderTasks();

      showToast(
        task.done ? "Задача выполнена!" : "Задача снова активна"
      );
    }


    // ИЗМЕНЕНИЕ ЗАДАЧИ

    if (action === "task-edit") {
      const task = state.tasks.find(item => item.id === id);
      if (!task) return;

      const newTitle = window.prompt(
        "Новое название задачи:",
        task.title
      );

      if (newTitle === null) return;

      const title = newTitle.trim();

      if (!title) {
        showToast("Название не может быть пустым");
        return;
      }

      const newDate = window.prompt(
        "Дата выполнения в формате ГГГГ-ММ-ДД. Оставь пустым, если срок не нужен:",
        task.due_date || ""
      );

      if (newDate === null) return;

      const dueDate = newDate.trim();

      if (
        dueDate &&
        !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)
      ) {
        showToast("Используй формат даты ГГГГ-ММ-ДД");
        return;
      }

      const updated = await apiRequest(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title,
          due_date: dueDate || null
        })
      });

      task.title = updated.title;
      task.due_date = updated.due_date;

      renderTasks();
      showToast("Задача изменена");
    }


    // УДАЛЕНИЕ ЗАДАЧИ

    if (action === "task-delete") {
      if (!window.confirm("Удалить эту задачу?")) return;

      await apiRequest(`/api/tasks/${id}`, {
        method: "DELETE"
      });

      state.tasks = state.tasks.filter(item => item.id !== id);

      renderTasks();
      showToast("Задача удалена");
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

  if (["home", "goals", "habits", "tasks", "profile"].includes(startPage)) {
    switchPage(startPage);
  }

  await loadData();
}

init();
