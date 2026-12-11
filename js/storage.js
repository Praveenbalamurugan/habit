(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    HABITS: "habitflow_habits_v1",
    COMPLETIONS: "habitflow_completions_v1",
    SETTINGS: "habitflow_settings_v1"
  };

  const CATEGORIES = {
    "Health & Fitness": {
      badgeClass: "bg-success-subtle text-success border border-success-subtle",
      iconBg: "bg-success-subtle text-success",
      color: "#10b981"
    },
    "Mindfulness": {
      badgeClass: "bg-info-subtle text-info border border-info-subtle",
      iconBg: "bg-info-subtle text-info",
      color: "#0ea5e9"
    },
    "Learning & Growth": {
      badgeClass: "bg-primary-subtle text-primary border border-primary-subtle",
      iconBg: "bg-primary-subtle text-primary",
      color: "#6366f1"
    },
    "Productivity": {
      badgeClass: "bg-warning-subtle text-warning border border-warning-subtle",
      iconBg: "bg-warning-subtle text-warning",
      color: "#f59e0b"
    },
    "Lifestyle": {
      badgeClass: "bg-danger-subtle text-danger border border-danger-subtle",
      iconBg: "bg-danger-subtle text-danger",
      color: "#ec4899"
    }
  };

  const HABIT_ICONS = [
    "bi-book-half",
    "bi-droplet-fill",
    "bi-bicycle",
    "bi-code-slash",
    "bi-wind",
    "bi-moon-stars-fill",
    "bi-heart-pulse-fill",
    "bi-journal-check",
    "bi-cup-hot-fill",
    "bi-lightning-charge-fill",
    "bi-alarm-fill",
    "bi-check2-circle"
  ];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatDateKey(date) {
    const d = date instanceof Date ? date : new Date(date);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseDateKey(dateKey) {
    const [y, m, d] = dateKey.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(date, offset) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
    return d;
  }

  function getTodayKey() {
    return formatDateKey(new Date());
  }

  function generateId() {
    return "hab_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function safeReadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.error("Failed reading LocalStorage key:", key, err);
      return fallback;
    }
  }

  function safeWriteJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error("Failed writing LocalStorage key:", key, err);
    }
  }

  function createSampleData() {
    const today = new Date();
    const createdAt = formatDateKey(addDays(today, -14));

    const sampleHabits = [
      {
        id: "hab_reading",
        name: "Reading Books",
        category: "Learning & Growth",
        weeklyTarget: 5,
        icon: "bi-book-half",
        notes: "Read 20 pages before bed",
        createdAt
      },
      {
        id: "hab_water",
        name: "Drinking Water",
        category: "Health & Fitness",
        weeklyTarget: 7,
        icon: "bi-droplet-fill",
        notes: "Drink 8 glasses throughout the day",
        createdAt
      },
      {
        id: "hab_exercise",
        name: "Daily Exercise",
        category: "Health & Fitness",
        weeklyTarget: 5,
        icon: "bi-bicycle",
        notes: "30 minutes cardio or strength training",
        createdAt
      },
      {
        id: "hab_coding",
        name: "Learning Programming",
        category: "Learning & Growth",
        weeklyTarget: 6,
        icon: "bi-code-slash",
        notes: "Practice algorithms or build a feature",
        createdAt
      },
      {
        id: "hab_meditation",
        name: "Meditation",
        category: "Mindfulness",
        weeklyTarget: 7,
        icon: "bi-wind",
        notes: "10 minutes mindful breathing",
        createdAt
      },
      {
        id: "hab_sleep",
        name: "Sleeping on Time",
        category: "Lifestyle",
        weeklyTarget: 7,
        icon: "bi-moon-stars-fill",
        notes: "Lights out by 10:30 PM",
        createdAt
      }
    ];

    // Seed realistic past 12 days (excluding today so user can check off today's habits live)
    const sampleSchedule = [
      { offset: -12, ids: ["hab_water", "hab_meditation", "hab_reading"] },
      { offset: -11, ids: ["hab_water", "hab_exercise", "hab_coding", "hab_sleep"] },
      { offset: -10, ids: ["hab_reading", "hab_water", "hab_exercise", "hab_coding", "hab_meditation", "hab_sleep"] },
      { offset: -9, ids: ["hab_water", "hab_coding", "hab_meditation"] },
      { offset: -8, ids: ["hab_reading", "hab_water", "hab_exercise", "hab_meditation", "hab_sleep"] },
      { offset: -7, ids: ["hab_water", "hab_exercise", "hab_coding", "hab_sleep"] },
      { offset: -6, ids: ["hab_reading", "hab_water", "hab_exercise", "hab_coding", "hab_meditation", "hab_sleep"] },
      { offset: -5, ids: ["hab_reading", "hab_water", "hab_coding", "hab_meditation"] },
      { offset: -4, ids: ["hab_water", "hab_exercise", "hab_coding", "hab_meditation", "hab_sleep"] },
      { offset: -3, ids: ["hab_reading", "hab_water", "hab_exercise", "hab_sleep"] },
      { offset: -2, ids: ["hab_reading", "hab_water", "hab_exercise", "hab_coding", "hab_meditation", "hab_sleep"] },
      { offset: -1, ids: ["hab_reading", "hab_water", "hab_coding", "hab_meditation", "hab_sleep"] }
    ];

    const completions = {};
    sampleSchedule.forEach((entry) => {
      const key = formatDateKey(addDays(today, entry.offset));
      completions[key] = Array.from(new Set(entry.ids));
    });

    return { sampleHabits, completions };
  }

  function initStorage() {
    const settings = safeReadJSON(STORAGE_KEYS.SETTINGS, null);
    if (!settings || !settings.initialized) {
      const { sampleHabits, completions } = createSampleData();
      safeWriteJSON(STORAGE_KEYS.HABITS, sampleHabits);
      safeWriteJSON(STORAGE_KEYS.COMPLETIONS, completions);
      safeWriteJSON(STORAGE_KEYS.SETTINGS, {
        theme: settings && settings.theme ? settings.theme : "light",
        weeklyGoal: 25,
        initialized: true
      });
    }
  }

  function getHabits() {
    const list = safeReadJSON(STORAGE_KEYS.HABITS, []);
    return Array.isArray(list) ? list : [];
  }

  function saveHabits(habits) {
    safeWriteJSON(STORAGE_KEYS.HABITS, habits);
  }

  function getCompletions() {
    const map = safeReadJSON(STORAGE_KEYS.COMPLETIONS, {});
    return map && typeof map === "object" && !Array.isArray(map) ? map : {};
  }

  function saveCompletions(completions) {
    safeWriteJSON(STORAGE_KEYS.COMPLETIONS, completions);
  }

  function getSettings() {
    const defaults = { theme: "light", weeklyGoal: 25, initialized: true };
    const stored = safeReadJSON(STORAGE_KEYS.SETTINGS, defaults);
    return Object.assign({}, defaults, stored);
  }

  function updateSettings(partial) {
    const next = Object.assign({}, getSettings(), partial, { initialized: true });
    safeWriteJSON(STORAGE_KEYS.SETTINGS, next);
    return next;
  }

  function addHabit({ name, category, weeklyTarget, icon, notes }) {
    const habits = getHabits();
    const newHabit = {
      id: generateId(),
      name: String(name || "").trim(),
      category: CATEGORIES[category] ? category : "Lifestyle",
      weeklyTarget: Math.min(7, Math.max(1, Number(weeklyTarget) || 5)),
      icon: HABIT_ICONS.includes(icon) ? icon : "bi-check2-circle",
      notes: String(notes || "").trim(),
      createdAt: getTodayKey()
    };
    habits.push(newHabit);
    saveHabits(habits);
    return newHabit;
  }

  function updateHabit(id, updates) {
    const habits = getHabits();
    const idx = habits.findIndex((h) => h.id === id);
    if (idx === -1) return null;

    habits[idx] = {
      ...habits[idx],
      name: updates.name !== undefined ? String(updates.name).trim() : habits[idx].name,
      category: CATEGORIES[updates.category] ? updates.category : habits[idx].category,
      weeklyTarget: updates.weeklyTarget !== undefined
        ? Math.min(7, Math.max(1, Number(updates.weeklyTarget) || 5))
        : habits[idx].weeklyTarget,
      icon: HABIT_ICONS.includes(updates.icon) ? updates.icon : habits[idx].icon,
      notes: updates.notes !== undefined ? String(updates.notes).trim() : habits[idx].notes
    };
    saveHabits(habits);
    return habits[idx];
  }

  function deleteHabit(id) {
    const habits = getHabits();
    const filtered = habits.filter((h) => h.id !== id);
    saveHabits(filtered);

    // Cascade delete: remove all tracking records for this habit
    const completions = getCompletions();
    let modified = false;
    Object.keys(completions).forEach((dateKey) => {
      const arr = Array.isArray(completions[dateKey]) ? completions[dateKey] : [];
      const nextArr = arr.filter((hid) => hid !== id);
      if (nextArr.length !== arr.length) {
        modified = true;
        if (nextArr.length === 0) {
          delete completions[dateKey];
        } else {
          completions[dateKey] = nextArr;
        }
      }
    });
    if (modified) {
      saveCompletions(completions);
    }
    return filtered.length !== habits.length;
  }

  function isHabitCompletedOnDate(habitId, dateKey) {
    const completions = getCompletions();
    const dayList = completions[dateKey];
    return Array.isArray(dayList) && dayList.includes(habitId);
  }

  function markHabitCompleted(habitId, dateKey = getTodayKey()) {
    const habits = getHabits();
    if (!habits.some((h) => h.id === habitId)) {
      return { changed: false, completed: false, error: "Habit not found" };
    }

    const completions = getCompletions();
    const existing = Array.isArray(completions[dateKey]) ? completions[dateKey] : [];

    // Prevent duplicate completion records for the same habit and date
    if (existing.includes(habitId)) {
      return { changed: false, completed: true, duplicate: true };
    }

    completions[dateKey] = [...existing, habitId];
    saveCompletions(completions);
    return { changed: true, completed: true, duplicate: false };
  }

  function undoHabitCompleted(habitId, dateKey = getTodayKey()) {
    const completions = getCompletions();
    const existing = Array.isArray(completions[dateKey]) ? completions[dateKey] : [];
    if (!existing.includes(habitId)) {
      return { changed: false, completed: false };
    }

    const updated = existing.filter((id) => id !== habitId);
    if (updated.length === 0) {
      delete completions[dateKey];
    } else {
      completions[dateKey] = updated;
    }
    saveCompletions(completions);
    return { changed: true, completed: false };
  }

  function toggleHabitCompletion(habitId, dateKey = getTodayKey()) {
    if (isHabitCompletedOnDate(habitId, dateKey)) {
      return undoHabitCompleted(habitId, dateKey);
    }
    return markHabitCompleted(habitId, dateKey);
  }

  function restoreSampleData() {
    const { sampleHabits, completions } = createSampleData();
    const currentSettings = getSettings();
    saveHabits(sampleHabits);
    saveCompletions(completions);
    updateSettings({ ...currentSettings, weeklyGoal: 25, initialized: true });
  }

  function clearAllData() {
    const currentSettings = getSettings();
    saveHabits([]);
    saveCompletions({});
    updateSettings({ ...currentSettings, initialized: true });
  }

  global.HabitFlowStorage = {
    CATEGORIES,
    HABIT_ICONS,
    formatDateKey,
    parseDateKey,
    addDays,
    getTodayKey,
    initStorage,
    getHabits,
    getCompletions,
    getSettings,
    updateSettings,
    addHabit,
    updateHabit,
    deleteHabit,
    isHabitCompletedOnDate,
    markHabitCompleted,
    undoHabitCompleted,
    toggleHabitCompletion,
    restoreSampleData,
    clearAllData
  };
})(window);
