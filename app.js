
const tg = window.Telegram?.WebApp;

if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#090d0a");
  tg.setBackgroundColor("#090d0a");
}

const state = {
  xp: 120,
  level: 1,
  goals: [
    { id: 1, title: "Прочитать 12 книг", done: true },
    { id: 2, title: "Начать регулярно тренироваться", done: true },
    { id: 3, title: "Создать свой проект", done: false },
    { id: 4, title: "Изучать программирование", done: false }
  ],
  habits: [
    { id: 1, title: "Читать 30 минут", done: true, streak: 3 },
    { id: 2, title: "Тренироваться", done: false, streak: 2 },
    { id: 3, title: "Учиться 90 минут", done: false, streak: 1 }
  ]
};

let nextId = 5;
let toastTimer;

const $ = (id) => document.getElementById(id);

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
}

function getUserName() {
  const user = tg?.initDataUnsafe?.user;
  return user?.first_name || "Пользователь";
}

function setupUser() {
  const name = getUserName();
  const firstLetter = name.trim().charAt(0).toUpperCase() || "U";

  $("welcome-name").textContent = `Привет, ${name}. Сегодня — ещё один шанс стать сильнее.`;
  $("profile-name").textContent = name;
  $("avatar").textContent = firstLetter;
  $("profile-avatar").textContent = firstLetter;
}

function setupDate() {
  const now = new Date();
  $("date-chip").textContent = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short"
  }).format(now);

  $("today-label").textContent = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(now).toUpperCase();
}

function updateXP() {
  const level = Math.floor(state.xp / 200) + 1;
  const xpInLevel = state.xp % 200;
  const nextLevelXP = 200 - xpInLevel;

  state.level = level;

  $("level-number").textContent = String(level).padStart(2, "0");
  $("xp-total").textContent = state.xp;
  $("xp-current").textContent = `${xpInLevel} / 200 XP`;
  $("xp-next").textContent = `До уровня ${level + 1}: ${nextLevelXP} XP`;
  $("xp-progress").style.width = `${(xpInLevel / 200) * 100}%`;
  $("profile-xp").textContent = `${state.xp} XP`;
}

function renderGoals() {
  const container = $("goals-list");
  $("goal-total").textContent = `${state.goals.length} целей`;

  if (!state.goals.length) {
    container.innerHTML = '<div class="task-item"><div class="task-info"><strong>Пока нет целей</strong><small>Добавь свою первую цель ниже.</small></div></div>';
  } else {
    container.innerHTML = state.goals.map(goal => `
      <div class="task-item ${goal.done ? "completed" : ""}">
        <button class="task-check ${goal.done ? "done" : ""}"
          data-action="goal-toggle" data-id="${goal.id}"
          aria-label="${goal.done ? "Отменить выполнение" : "Выполнить цель"}">
          ${goal.done ? "✓" : ""}
        </button>
        <div class="task-info">
          <strong>${escapeHTML(goal.title)}</strong>
          <small>${goal.done ? "Цель выполнена" : "В процессе"}</small>
        </div>
        <span class="task-meta">${goal.done ? "DONE" : "+20 XP"}</span>
        <button class="delete-button" data-action="goal-delete" data-id="${goal.id}" aria-label="Удалить цель">×</button>
      </div>
    `).join("");
  }

  updateStats();
}

function renderHabits() {
  const container = $("habits-list");
  const homeContainer = $("home-habits");

  const habitMarkup = (habit, compact = false) => `
    <div class="task-item ${habit.done ? "completed" : ""}">
      <button class="task-check ${habit.done ? "done" : ""}"
        data-action="habit-toggle" data-id="${habit.id}"
        aria-label="${habit.done ? "Отменить выполнение" : "Отметить выполнение"}">
        ${habit.done ? "✓" : ""}
      </button>
      <div class="task-info">
        <strong>${escapeHTML(habit.title)}</strong>
        <small>${habit.done ? "Выполнено сегодня" : `🔥 Серия: ${habit.streak} дн.`}</small>
      </div>
      ${compact ? "" : `<span class="task-meta">${habit.done ? "DONE" : "+10 XP"}</span>
      <button class="delete-button" data-action="habit-delete" data-id="${habit.id}" aria-label="Удалить привычку">×</button>`}
    </div>
  `;

  if (!state.habits.length) {
    container.innerHTML = '<div class="task-item"><div class="task-info"><strong>Пока нет привычек</strong><small>Добавь первое ежедневное действие.</small></div></div>';
    homeContainer.innerHTML = '<div class="task-item"><div class="task-info"><strong>Добавь первую привычку</strong></div></div>';
  } else {
    container.innerHTML = state.habits.map(h => habitMarkup(h)).join("");
    homeContainer.innerHTML = state.habits.slice(0, 3).map(h => habitMarkup(h, true)).join("");
  }

  updateStats();
}

function updateStats() {
  const completedGoals = state.goals.filter(g => g.done).length;
  const completedHabits = state.habits.filter(h => h.done).length;

  $("goals-count").textContent = `${completedGoals}/${state.goals.length}`;
  $("habits-count").textContent = `${completedHabits}/${state.habits.length}`;
  $("habit-done-big").textContent = completedHabits;
  $("habit-total-big").textContent = state.habits.length;

  const goalPercent = state.goals.length
    ? completedGoals / state.goals.length
    : 0;
  const habitPercent = state.habits.length
    ? completedHabits / state.habits.length
    : 0;

  const productivity = Math.round(((goalPercent + habitPercent) / 2) * 100);
  $("week-count").textContent = `${productivity}%`;
}

function switchPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.id === `page-${pageName}`);
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === pageName);
  });

  if (tg?.HapticFeedback) {
    tg.HapticFeedback.selectionChanged();
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => switchPage(button.dataset.page));
});

$("goal-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const input = $("goal-input");
  const title = input.value.trim();

  if (!title) return;

  state.goals.push({ id: nextId++, title, done: false });
  input.value = "";
  renderGoals();
  showToast("Новая цель добавлена!");
});

$("habit-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const input = $("habit-input");
  const title = input.value.trim();

  if (!title) return;

  state.habits.push({
    id: nextId++,
    title,
    done: false,
    streak: 0
  });

  input.value = "";
  renderHabits();
  showToast("Новая привычка добавлена!");
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  if (action === "goal-toggle") {
    const goal = state.goals.find(item => item.id === id);
    if (!goal) return;

    goal.done = !goal.done;
    if (goal.done) {
      state.xp += 20;
      showToast("+20 XP. Отличная работа!");
    } else {
      state.xp = Math.max(0, state.xp - 20);
      showToast("Выполнение цели отменено");
    }

    updateXP();
    renderGoals();
  }

  if (action === "goal-delete") {
    state.goals = state.goals.filter(item => item.id !== id);
    renderGoals();
    showToast("Цель удалена");
  }

  if (action === "habit-toggle") {
    const habit = state.habits.find(item => item.id === id);
    if (!habit) return;

    habit.done = !habit.done;

    if (habit.done) {
      habit.streak += 1;
      state.xp += 10;
      showToast("+10 XP. Привычка выполнена!");
    } else {
      habit.streak = Math.max(0, habit.streak - 1);
      state.xp = Math.max(0, state.xp - 10);
      showToast("Отметка отменена");
    }

    updateXP();
    renderHabits();
  }

  if (action === "habit-delete") {
    state.habits = state.habits.filter(item => item.id !== id);
    renderHabits();
    showToast("Привычка удалена");
  }

  if (tg?.HapticFeedback) {
    tg.HapticFeedback.impactOccurred("light");
  }
});

function init() {
  setupUser();
  setupDate();
  updateXP();
  renderGoals();
  renderHabits();

  const params = new URLSearchParams(window.location.search);
  const startPage = params.get("page");

  if (["home", "goals", "habits", "profile"].includes(startPage)) {
    switchPage(startPage);
  }
}

init();
