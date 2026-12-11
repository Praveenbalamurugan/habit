(function () {
  "use strict";

  const Storage = window.HabitFlowStorage;
  const Analytics = window.HabitFlowAnalytics;

  const VIEW_TITLES = {
    dashboard: "Dashboard",
    habits: "My Habits",
    analytics: "Progress Analytics",
    streaks: "Streaks & Badges",
    calendar: "Habit Calendar"
  };

  const MOTIVATIONAL_QUOTES = [
    {
      heading: "Small daily steps create big transformations.",
      subtext: "Consistency beats intensity — check off one habit right now."
    },
    {
      heading: "We are what we repeatedly do.",
      subtext: "Excellence is not an act, but a daily habit you build."
    },
    {
      heading: "Don't break the chain.",
      subtext: "Every checkmark today protects the streak you worked hard to build."
    },
    {
      heading: "Focus on showing up, even on busy days.",
      subtext: "A 10-minute effort still keeps your momentum alive."
    },
    {
      heading: "Your future self is cheering for today's choices.",
      subtext: "Stay patient, stay steady, and watch your progress compound."
    },
    {
      heading: "Discipline is choosing what you want most over what you want now.",
      subtext: "One completed habit sparks confidence for the next."
    }
  ];

  const state = {
    activeView: "dashboard",
    searchQuery: "",
    categoryFilter: "all",
    sortBy: "pending-first",
    quoteIndex: 0,
    pendingDeleteId: null,
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(),
    selectedDateKey: Storage.getTodayKey(),
    clearConfirmArmed: false
  };

  let habitModalInstance = null;
  let deleteModalInstance = null;
  let weeklyGoalModalInstance = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message, variant = "primary") {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const iconMap = {
      success: "bi-check-circle-fill text-success",
      warning: "bi-arrow-counterclockwise text-warning",
      danger: "bi-trash3-fill text-danger",
      primary: "bi-info-circle-fill text-primary"
    };

    const toastEl = document.createElement("div");
    toastEl.className = "toast align-items-center border-0 shadow rounded-3";
    toastEl.setAttribute("role", "alert");
    toastEl.setAttribute("aria-live", "assertive");
    toastEl.setAttribute("aria-atomic", "true");
    toastEl.innerHTML = `
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center gap-2 fw-medium">
          <i class="bi ${iconMap[variant] || iconMap.primary}"></i>
          <span>${escapeHtml(message)}</span>
        </div>
        <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;

    container.appendChild(toastEl);
    const toast = new bootstrap.Toast(toastEl, { delay: 2600 });
    toastEl.addEventListener("hidden.bs.toast", () => toastEl.remove());
    toast.show();
  }

  function updateCurrentDateDisplay() {
    const now = new Date();
    const formatted = now.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
    const dateEl = document.getElementById("currentDateDisplay");
    if (dateEl) dateEl.textContent = formatted;

    const hour = now.getHours();
    let greeting = "Good Evening";
    if (hour < 12) greeting = "Good Morning";
    else if (hour < 17) greeting = "Good Afternoon";
    const greetingBadge = document.getElementById("greetingBadge");
    if (greetingBadge) greetingBadge.textContent = greeting;
  }

  function applyTheme(theme) {
    const validTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-bs-theme", validTheme);
    const icon = document.getElementById("themeIcon");
    const label = document.getElementById("themeLabel");
    if (icon) {
      icon.className = validTheme === "dark" ? "bi bi-sun-fill text-warning" : "bi bi-moon-stars-fill";
    }
    if (label) {
      label.textContent = validTheme === "dark" ? "Light" : "Dark";
    }
  }

  function populateCategoryControls() {
    const categories = Object.keys(Storage.CATEGORIES);

    document.querySelectorAll(".habit-category-filter").forEach((select) => {
      const currentVal = state.categoryFilter;
      select.innerHTML = `<option value="all">All Categories</option>` +
        categories.map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join("");
      select.value = currentVal;
    });

    const pillsContainer = document.getElementById("categoryFilterPills");
    if (pillsContainer) {
      const pills = [`<button type="button" class="btn btn-sm rounded-pill px-3 category-pill-btn ${state.categoryFilter === "all" ? "active" : ""}" data-cat-pill="all">All</button>`];
      categories.forEach((cat) => {
        const activeClass = state.categoryFilter === cat ? "active" : "";
        pills.push(
          `<button type="button" class="btn btn-sm rounded-pill px-3 category-pill-btn ${activeClass}" data-cat-pill="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
        );
      });
      pillsContainer.innerHTML = pills.join("");
    }
  }

  function populateIconPicker(selectedIcon = "bi-check2-circle") {
    const picker = document.getElementById("habitIconPicker");
    const hiddenInput = document.getElementById("habitIconInput");
    if (!picker || !hiddenInput) return;

    hiddenInput.value = selectedIcon;
    picker.innerHTML = Storage.HABIT_ICONS.map((iconClass) => {
      const isActive = iconClass === selectedIcon ? "active" : "";
      return `
        <button type="button" class="icon-pick-btn ${isActive}" data-icon="${iconClass}" title="${iconClass}">
          <i class="bi ${iconClass} fs-5"></i>
        </button>
      `;
    }).join("");
  }

  function getFilteredAndSortedHabits(habits, completions) {
    const todayKey = Storage.getTodayKey();
    const query = state.searchQuery.trim().toLowerCase();

    const enriched = habits
      .filter((habit) => {
        if (state.categoryFilter !== "all" && habit.category !== state.categoryFilter) {
          return false;
        }
        if (query) {
          const inName = habit.name.toLowerCase().includes(query);
          const inNotes = (habit.notes || "").toLowerCase().includes(query);
          const inCat = habit.category.toLowerCase().includes(query);
          if (!inName && !inNotes && !inCat) return false;
        }
        return true;
      })
      .map((habit) => {
        const isCompletedToday = Storage.isHabitCompletedOnDate(habit.id, todayKey);
        const streak = Analytics.calculateHabitStreaks(habit.id, completions);
        const weeklyDone = Analytics.getHabitWeeklyCount(habit.id, completions);
        return { habit, isCompletedToday, streak, weeklyDone };
      });

    enriched.sort((a, b) => {
      if (state.sortBy === "pending-first") {
        if (a.isCompletedToday !== b.isCompletedToday) return a.isCompletedToday ? 1 : -1;
        return a.habit.name.localeCompare(b.habit.name);
      }
      if (state.sortBy === "completed-first") {
        if (a.isCompletedToday !== b.isCompletedToday) return a.isCompletedToday ? -1 : 1;
        return a.habit.name.localeCompare(b.habit.name);
      }
      if (state.sortBy === "streak-desc") {
        if (b.streak.current !== a.streak.current) return b.streak.current - a.streak.current;
        return b.streak.longest - a.streak.longest;
      }
      return a.habit.name.localeCompare(b.habit.name);
    });

    return enriched;
  }

  function createHabitCardHTML(item) {
    const { habit, isCompletedToday, streak, weeklyDone } = item;
    const catMeta = Storage.CATEGORIES[habit.category] || Storage.CATEGORIES["Lifestyle"];
    const target = habit.weeklyTarget || 5;
    const weeklyPct = Math.min(100, Math.round((weeklyDone / target) * 100));

    return `
      <div class="col-md-6 col-xl-4">
        <div class="card habit-card rounded-4 border h-100 ${isCompletedToday ? "is-completed" : ""}">
          <div class="card-body p-3 p-md-4 d-flex flex-column justify-content-between gap-3">
            <div>
              <div class="d-flex align-items-start justify-content-between gap-2 mb-3">
                <div class="d-flex align-items-center gap-3 min-w-0">
                  <div class="habit-icon-box ${catMeta.iconBg}">
                    <i class="bi ${escapeHtml(habit.icon || "bi-check2-circle")}"></i>
                  </div>
                  <div class="min-w-0">
                    <h4 class="h6 fw-bold mb-1 text-truncate ${isCompletedToday ? "habit-title-completed" : ""}" title="${escapeHtml(habit.name)}">
                      ${escapeHtml(habit.name)}
                    </h4>
                    <span class="badge rounded-pill ${catMeta.badgeClass} fw-medium">${escapeHtml(habit.category)}</span>
                  </div>
                </div>

                <div class="dropdown flex-shrink-0">
                  <button class="btn btn-sm btn-link text-body-secondary p-1" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Habit actions">
                    <i class="bi bi-three-dots-vertical"></i>
                  </button>
                  <ul class="dropdown-menu dropdown-menu-end rounded-3 shadow-sm">
                    <li>
                      <button type="button" class="dropdown-item d-flex align-items-center gap-2" data-action="edit" data-habit-id="${escapeHtml(habit.id)}">
                        <i class="bi bi-pencil-square text-primary"></i> Edit Habit
                      </button>
                    </li>
                    <li>
                      <button type="button" class="dropdown-item d-flex align-items-center gap-2 text-danger" data-action="delete" data-habit-id="${escapeHtml(habit.id)}">
                        <i class="bi bi-trash3"></i> Delete Habit
                      </button>
                    </li>
                  </ul>
                </div>
              </div>

              ${habit.notes ? `<p class="small text-body-secondary mb-3">${escapeHtml(habit.notes)}</p>` : ""}

              <div class="d-flex align-items-center justify-content-between small mb-2">
                <span class="d-inline-flex align-items-center gap-1 fw-semibold text-warning">
                  <i class="bi bi-fire"></i> ${streak.current}d streak
                </span>
                <span class="text-body-secondary">Weekly: <strong class="text-body-emphasis">${weeklyDone}/${target}</strong></span>
              </div>
              <div class="progress" style="height: 6px;">
                <div class="progress-bar ${weeklyDone >= target ? "bg-success" : "bg-primary"} rounded-pill" style="width: ${weeklyPct}%;"></div>
              </div>
            </div>

            <div class="d-flex align-items-center justify-content-between gap-2 pt-2 border-top">
              <div class="form-check mb-0">
                <input class="form-check-input" type="checkbox" id="chk_${escapeHtml(habit.id)}_${Math.random().toString(36).slice(2, 6)}"
                  ${isCompletedToday ? "checked" : ""} data-action="toggle" data-habit-id="${escapeHtml(habit.id)}" aria-label="Mark ${escapeHtml(habit.name)} as completed" />
                <label class="form-check-label small fw-semibold ${isCompletedToday ? "text-success" : "text-body-secondary"}">
                  ${isCompletedToday ? "Completed Today" : "Pending Today"}
                </label>
              </div>

              <div class="d-flex align-items-center gap-1">
                <button type="button" class="btn btn-sm ${isCompletedToday ? "btn-outline-success" : "btn-primary"} rounded-3 px-3 fw-semibold habit-complete-btn"
                  data-action="toggle" data-habit-id="${escapeHtml(habit.id)}">
                  ${isCompletedToday
                    ? `<i class="bi bi-arrow-counterclockwise me-1"></i>Undo`
                    : `<i class="bi bi-check2 me-1"></i>Complete`}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderEmptyHabitsState(hasAnyHabits) {
    if (!hasAnyHabits) {
      return `
        <div class="col-12">
          <div class="text-center py-5 px-3 border rounded-4 bg-body-tertiary">
            <div class="kpi-icon bg-primary-subtle text-primary rounded-circle mx-auto mb-3" style="width:56px;height:56px;">
              <i class="bi bi-journal-plus fs-4"></i>
            </div>
            <h4 class="h5 fw-bold mb-2">No Habits Created Yet</h4>
            <p class="text-body-secondary small mb-3 mx-auto" style="max-width: 420px;">
              Start building better routines by adding your first daily habit, or restore the starter habit pack.
            </p>
            <div class="d-flex justify-content-center gap-2 flex-wrap">
              <button type="button" class="btn btn-primary rounded-3 px-4 fw-semibold" data-action="open-add">
                <i class="bi bi-plus-lg me-1"></i>Add Your First Habit
              </button>
              <button type="button" class="btn btn-outline-secondary rounded-3 px-3" data-action="restore-sample">
                <i class="bi bi-arrow-counterclockwise me-1"></i>Load Sample Habits
              </button>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="col-12">
        <div class="text-center py-4 px-3 border rounded-4 bg-body-tertiary">
          <i class="bi bi-search fs-2 text-body-secondary d-block mb-2"></i>
          <h4 class="h6 fw-bold mb-1">No habits match your current filter</h4>
          <p class="text-body-secondary small mb-3">Try adjusting your search query or category filter.</p>
          <button type="button" class="btn btn-outline-primary btn-sm rounded-3" data-action="clear-filters">
            Clear Filters
          </button>
        </div>
      </div>
    `;
  }

  function renderMotivation(metrics) {
    const quote = MOTIVATIONAL_QUOTES[state.quoteIndex % MOTIVATIONAL_QUOTES.length];
    const headingEl = document.getElementById("motivationalHeading");
    const subtextEl = document.getElementById("motivationalSubtext");
    const progressEl = document.getElementById("motivationProgressText");

    if (headingEl) headingEl.textContent = quote.heading;
    if (subtextEl) subtextEl.textContent = quote.subtext;

    if (progressEl) {
      if (metrics.totalHabits === 0) {
        progressEl.textContent = "Add a habit to start tracking";
      } else if (metrics.dailyPercent === 100) {
        progressEl.textContent = "All habits completed today — amazing job!";
      } else if (metrics.dailyPercent >= 50) {
        progressEl.textContent = `${metrics.dailyPercent}% done today — you're past halfway!`;
      } else if (metrics.completedToday > 0) {
        progressEl.textContent = `${metrics.completedToday} of ${metrics.totalHabits} done — keep rolling!`;
      } else {
        progressEl.textContent = `${metrics.totalHabits} habits ready for today`;
      }
    }
  }

  function renderDashboardAndHabits(metrics) {
    const habits = Storage.getHabits();
    const completions = Storage.getCompletions();

    // Update Sidebar & Navbar Badges
    const sidebarCount = document.getElementById("sidebarHabitCount");
    const mobileCount = document.getElementById("mobileHabitCount");
    if (sidebarCount) sidebarCount.textContent = metrics.totalHabits;
    if (mobileCount) mobileCount.textContent = metrics.totalHabits;

    const navbarStreakValue = document.getElementById("navbarStreakValue");
    if (navbarStreakValue) navbarStreakValue.textContent = metrics.overallStreaks.current;

    // Sidebar Goal Mini Card
    const sbGoalPct = document.getElementById("sidebarGoalPercent");
    const sbGoalBar = document.getElementById("sidebarGoalBar");
    const sbGoalText = document.getElementById("sidebarGoalText");
    if (sbGoalPct) sbGoalPct.textContent = `${metrics.weeklyGoalPercent}%`;
    if (sbGoalBar) sbGoalBar.style.width = `${metrics.weeklyGoalPercent}%`;
    if (sbGoalText) sbGoalText.textContent = `${metrics.weekCheckins} / ${metrics.weeklyGoal} done`;

    // Dashboard KPIs
    document.getElementById("kpiTotalHabits").textContent = metrics.totalHabits;
    document.getElementById("kpiCompletedToday").textContent = metrics.completedToday;
    document.getElementById("kpiPendingToday").textContent = metrics.pendingToday;
    document.getElementById("kpiDailyPercent").textContent = `${metrics.dailyPercent}%`;
    document.getElementById("kpiDailyProgressBar").style.width = `${metrics.dailyPercent}%`;

    document.getElementById("dashboardWeeklyAvgBadge").textContent = `${metrics.weeklyAverageRate}% weekly avg`;
    document.getElementById("dashCurrentStreak").textContent = `${metrics.overallStreaks.current}d`;
    document.getElementById("dashLongestStreak").textContent = `${metrics.overallStreaks.longest}d`;

    // Weekly Goal Card
    document.getElementById("weeklyGoalCountText").textContent = `${metrics.weekCheckins} / ${metrics.weeklyGoal}`;
    document.getElementById("weeklyGoalProgressBar").style.width = `${metrics.weeklyGoalPercent}%`;
    const remaining = Math.max(0, metrics.weeklyGoal - metrics.weekCheckins);
    const goalBadge = document.getElementById("weeklyGoalStatusBadge");
    const goalRemainingText = document.getElementById("weeklyGoalRemainingText");
    if (remaining === 0) {
      goalBadge.className = "badge rounded-pill bg-success text-white";
      goalBadge.textContent = "Goal Achieved!";
      goalRemainingText.textContent = "Awesome! You reached your weekly check-in target.";
    } else {
      goalBadge.className = "badge rounded-pill bg-primary-subtle text-primary";
      goalBadge.textContent = `${metrics.weeklyGoalPercent}% Complete`;
      goalRemainingText.textContent = `${remaining} check-in${remaining === 1 ? "" : "s"} remaining this week`;
    }

    renderMotivation(metrics);

    // Sync filter input values across Dashboard & My Habits views
    document.querySelectorAll(".habit-search-input").forEach((inp) => {
      if (inp.value !== state.searchQuery) inp.value = state.searchQuery;
    });
    document.querySelectorAll(".habit-category-filter").forEach((sel) => {
      sel.value = state.categoryFilter;
    });
    document.querySelectorAll(".habit-sort-select").forEach((sel) => {
      sel.value = state.sortBy;
    });
    populateCategoryControls();

    // Render Habit Grids
    const items = getFilteredAndSortedHabits(habits, completions);
    const html = items.length > 0
      ? items.map(createHabitCardHTML).join("")
      : renderEmptyHabitsState(habits.length > 0);

    const dashGrid = document.getElementById("dashboardHabitsGrid");
    const allGrid = document.getElementById("allHabitsGrid");
    if (dashGrid) dashGrid.innerHTML = html;
    if (allGrid) allGrid.innerHTML = html;
  }

  function renderAnalyticsView(metrics) {
    document.getElementById("analyticsDailyRate").textContent = `${metrics.dailyPercent}%`;
    document.getElementById("analyticsDailyCount").textContent = `${metrics.completedToday}/${metrics.totalHabits} today`;
    document.getElementById("analyticsDailyBar").style.width = `${metrics.dailyPercent}%`;

    document.getElementById("analyticsWeeklyRate").textContent = `${metrics.weeklyAverageRate}%`;
    document.getElementById("analyticsWeeklyCount").textContent = `${metrics.sum7Completed} check-ins`;
    document.getElementById("analyticsWeeklyBar").style.width = `${metrics.weeklyAverageRate}%`;

    document.getElementById("analyticsMonthlyRate").textContent = `${metrics.monthlyAverageRate}%`;
    document.getElementById("analyticsMonthlyCount").textContent = `${metrics.sum30Completed} check-ins`;
    document.getElementById("analyticsMonthlyBar").style.width = `${metrics.monthlyAverageRate}%`;

    document.getElementById("analyticsOverallRate").textContent = `${metrics.overallCompletionRate}%`;
    document.getElementById("analyticsTotalAllTime").textContent = `${metrics.overallStreaks.totalCheckins} total`;
    document.getElementById("analyticsOverallBar").style.width = `${metrics.overallCompletionRate}%`;

    const listEl = document.getElementById("bestPerformingHabitsList");
    if (!listEl) return;

    if (metrics.habitPerformances.length === 0) {
      listEl.innerHTML = `<div class="text-center text-body-secondary py-4 small">Add habits and log completions to see top performers.</div>`;
      return;
    }

    listEl.innerHTML = metrics.habitPerformances.map((perf, idx) => {
      const catMeta = Storage.CATEGORIES[perf.habit.category] || Storage.CATEGORIES["Lifestyle"];
      const rankBadge = idx === 0
        ? "bg-warning text-dark"
        : idx === 1
          ? "bg-secondary-subtle text-body-emphasis"
          : "bg-body-tertiary text-body-secondary";

      return `
        <div class="d-flex align-items-center justify-content-between gap-3 p-2 rounded-3 bg-body-tertiary">
          <div class="d-flex align-items-center gap-3 min-w-0 flex-grow-1">
            <span class="badge rounded-circle d-inline-flex align-items-center justify-content-center ${rankBadge}" style="width:28px;height:28px;">
              ${idx + 1}
            </span>
            <div class="habit-icon-box ${catMeta.iconBg}" style="width:36px;height:36px;font-size:1rem;">
              <i class="bi ${escapeHtml(perf.habit.icon)}"></i>
            </div>
            <div class="min-w-0 flex-grow-1">
              <div class="fw-semibold small text-truncate">${escapeHtml(perf.habit.name)}</div>
              <div class="text-body-secondary" style="font-size: 0.75rem;">
                ${perf.totalCompletions} total &bull; ${perf.currentStreak}d current &bull; ${perf.longestStreak}d best
              </div>
            </div>
          </div>
          <div class="text-end flex-shrink-0" style="min-width: 90px;">
            <div class="fw-bold small text-primary">${perf.rate30}%</div>
            <div class="progress mt-1" style="height: 5px;">
              <div class="progress-bar bg-primary rounded-pill" style="width: ${perf.rate30}%;"></div>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderStreaksView(metrics) {
    document.getElementById("streakPageCurrent").textContent = metrics.overallStreaks.current;
    document.getElementById("streakPageLongest").textContent = metrics.overallStreaks.longest;
    document.getElementById("streakPageTotalCheckins").textContent = metrics.overallStreaks.totalCheckins;
    document.getElementById("streakPagePerfectDays").textContent = metrics.overallStreaks.perfectDays;

    const unlockedCount = metrics.badges.filter((b) => b.unlocked).length;
    document.getElementById("badgesUnlockedCount").textContent = `${unlockedCount} / ${metrics.badges.length} Unlocked`;

    const badgesGrid = document.getElementById("achievementBadgesGrid");
    if (badgesGrid) {
      badgesGrid.innerHTML = metrics.badges.map((badge) => {
        const pct = Math.min(100, Math.round((badge.progress / badge.target) * 100));
        return `
          <div class="col-sm-6 col-lg-3">
            <div class="card badge-card rounded-4 border h-100 ${badge.unlocked ? "is-unlocked" : "is-locked"}">
              <div class="card-body p-3 d-flex flex-column justify-content-between text-center">
                <div>
                  <div class="badge-emblem ${badge.colorClass} mx-auto mb-2">
                    <i class="bi ${badge.icon}"></i>
                  </div>
                  <div class="d-flex align-items-center justify-content-center gap-1 mb-1">
                    <h4 class="h6 fw-bold mb-0">${escapeHtml(badge.title)}</h4>
                  </div>
                  <p class="text-body-secondary small mb-3">${escapeHtml(badge.description)}</p>
                </div>
                <div>
                  <div class="d-flex justify-content-between small mb-1">
                    <span class="${badge.unlocked ? "text-success fw-semibold" : "text-body-secondary"}">
                      ${badge.unlocked ? '<i class="bi bi-unlock-fill me-1"></i>Unlocked' : '<i class="bi bi-lock-fill me-1"></i>Locked'}
                    </span>
                    <span class="text-body-secondary">${badge.progress}/${badge.target}</span>
                  </div>
                  <div class="progress" style="height: 6px;">
                    <div class="progress-bar ${badge.unlocked ? "bg-warning" : "bg-secondary"} rounded-pill" style="width: ${pct}%;"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
      }).join("");
    }

    const perHabitGrid = document.getElementById("perHabitStreaksGrid");
    if (perHabitGrid) {
      if (metrics.habitPerformances.length === 0) {
        perHabitGrid.innerHTML = `<div class="col-12 text-center text-body-secondary py-3 small">No habits to display streaks for.</div>`;
      } else {
        perHabitGrid.innerHTML = metrics.habitPerformances.map((perf) => {
          const catMeta = Storage.CATEGORIES[perf.habit.category] || Storage.CATEGORIES["Lifestyle"];
          return `
            <div class="col-md-6 col-xl-4">
              <div class="p-3 rounded-4 border bg-body-tertiary h-100 d-flex align-items-center justify-content-between gap-3">
                <div class="d-flex align-items-center gap-3 min-w-0">
                  <div class="habit-icon-box ${catMeta.iconBg}">
                    <i class="bi ${escapeHtml(perf.habit.icon)}"></i>
                  </div>
                  <div class="min-w-0">
                    <div class="fw-bold text-truncate">${escapeHtml(perf.habit.name)}</div>
                    <small class="text-body-secondary">${perf.totalCompletions} total check-ins</small>
                  </div>
                </div>
                <div class="text-end flex-shrink-0">
                  <div class="fw-bold text-warning"><i class="bi bi-fire me-1"></i>${perf.currentStreak}d</div>
                  <small class="text-body-secondary">Best: ${perf.longestStreak}d</small>
                </div>
              </div>
            </div>
          `;
        }).join("");
      }
    }
  }

  function renderCalendarView() {
    const habits = Storage.getHabits();
    const completions = Storage.getCompletions();
    const habitIdsSet = new Set(habits.map((h) => h.id));
    const todayKey = Storage.getTodayKey();

    const year = state.calendarYear;
    const month = state.calendarMonth;
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startWeekday = firstDay.getDay(); // 0=Sun

    const monthTitleEl = document.getElementById("calendarMonthTitle");
    if (monthTitleEl) {
      monthTitleEl.textContent = firstDay.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric"
      });
    }

    const daysGrid = document.getElementById("calendarDaysGrid");
    if (!daysGrid) return;

    const cells = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push(`<div class="calendar-day-cell is-empty" aria-hidden="true"></div>`);
    }

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const dateObj = new Date(year, month, dayNum);
      const dateKey = Storage.formatDateKey(dateObj);
      const isFuture = dateKey > todayKey;
      const isToday = dateKey === todayKey;
      const isSelected = dateKey === state.selectedDateKey;

      const dayList = Array.isArray(completions[dateKey]) ? completions[dateKey] : [];
      const validDone = new Set(dayList.filter((id) => habitIdsSet.has(id))).size;
      const total = habits.length;

      let statusClass = "";
      if (!isFuture && total > 0) {
        if (validDone >= total) statusClass = "status-all";
        else if (validDone > 0) statusClass = "status-partial";
      }

      const classes = [
        "calendar-day-cell",
        statusClass,
        isFuture ? "is-future" : "",
        isToday ? "is-today" : "",
        isSelected ? "is-selected" : ""
      ].filter(Boolean).join(" ");

      cells.push(`
        <button type="button" class="${classes}" data-date-key="${dateKey}" ${isFuture ? "disabled" : ""}>
          <div class="d-flex justify-content-between align-items-center w-100">
            <span class="fw-bold small">${dayNum}</span>
            ${isToday ? '<span class="badge bg-primary rounded-pill" style="font-size:0.6rem;">Today</span>' : ""}
          </div>
          <div class="small mt-1 ${validDone > 0 ? "fw-semibold" : "text-body-secondary"}" style="font-size: 0.72rem;">
            ${isFuture ? "Upcoming" : `${validDone}/${total}`}
          </div>
        </button>
      `);
    }

    daysGrid.innerHTML = cells.join("");

    // Render Selected Day Inspector
    renderSelectedDayInspector();
  }

  function renderSelectedDayInspector() {
    const habits = Storage.getHabits();
    const completions = Storage.getCompletions();
    const todayKey = Storage.getTodayKey();
    const dateKey = state.selectedDateKey > todayKey ? todayKey : state.selectedDateKey;
    const dateObj = Storage.parseDateKey(dateKey);

    const badgeEl = document.getElementById("selectedDayBadge");
    const fullDateEl = document.getElementById("selectedDayFullDate");
    const summaryEl = document.getElementById("selectedDaySummary");
    const barEl = document.getElementById("selectedDayProgressBar");
    const listEl = document.getElementById("selectedDayHabitsList");

    if (badgeEl) {
      badgeEl.textContent = dateKey === todayKey ? "Today" : "Past Record";
      badgeEl.className = `badge rounded-pill ${dateKey === todayKey ? "bg-primary-subtle text-primary" : "bg-secondary-subtle text-body-emphasis"}`;
    }

    if (fullDateEl) {
      fullDateEl.textContent = dateObj.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric"
      });
    }

    const dayList = Array.isArray(completions[dateKey]) ? completions[dateKey] : [];
    const completedSet = new Set(dayList);
    const completedCount = habits.filter((h) => completedSet.has(h.id)).length;
    const pct = habits.length > 0 ? Math.round((completedCount / habits.length) * 100) : 0;

    if (summaryEl) summaryEl.textContent = `${completedCount} of ${habits.length} habits completed (${pct}%)`;
    if (barEl) barEl.style.width = `${pct}%`;

    if (!listEl) return;

    if (habits.length === 0) {
      listEl.innerHTML = `<div class="text-center text-body-secondary py-4 small">No habits configured yet.</div>`;
      return;
    }

    listEl.innerHTML = habits.map((habit) => {
      const done = completedSet.has(habit.id);
      const catMeta = Storage.CATEGORIES[habit.category] || Storage.CATEGORIES["Lifestyle"];
      return `
        <div class="d-flex align-items-center justify-content-between gap-2 p-2 rounded-3 border ${done ? "border-success-subtle bg-success-subtle bg-opacity-10" : "bg-body-tertiary"}">
          <div class="d-flex align-items-center gap-2 min-w-0">
            <div class="habit-icon-box ${catMeta.iconBg}" style="width:34px;height:34px;font-size:0.95rem;">
              <i class="bi ${escapeHtml(habit.icon)}"></i>
            </div>
            <div class="min-w-0">
              <div class="small fw-semibold text-truncate">${escapeHtml(habit.name)}</div>
              <span class="badge ${done ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning"}" style="font-size:0.68rem;">
                ${done ? "Completed" : "Pending"}
              </span>
            </div>
          </div>
          <button type="button" class="btn btn-sm ${done ? "btn-outline-success" : "btn-primary"} rounded-3 px-2 py-1"
            data-cal-toggle="${escapeHtml(habit.id)}" data-cal-date="${dateKey}">
            ${done ? "Undo" : "Mark"}
          </button>
        </div>
      `;
    }).join("");
  }

  function renderAll() {
    updateCurrentDateDisplay();
    const metrics = Analytics.computeDashboardMetrics();
    renderDashboardAndHabits(metrics);
    renderAnalyticsView(metrics);
    renderStreaksView(metrics);
    renderCalendarView();
    Analytics.renderCharts(metrics);
  }

  function switchView(viewName) {
    if (!VIEW_TITLES[viewName]) viewName = "dashboard";
    state.activeView = viewName;

    document.querySelectorAll(".app-view").forEach((sec) => {
      sec.classList.toggle("d-none", sec.id !== `view-${viewName}`);
    });

    document.querySelectorAll(".sidebar-nav .nav-link").forEach((link) => {
      link.classList.toggle("active", link.dataset.view === viewName);
    });

    const titleEl = document.getElementById("currentViewTitle");
    if (titleEl) titleEl.textContent = VIEW_TITLES[viewName];

    // Re-render charts cleanly when analytics or dashboard becomes visible
    if (viewName === "dashboard" || viewName === "analytics") {
      const metrics = Analytics.computeDashboardMetrics();
      Analytics.renderCharts(metrics);
    }
  }

  function openAddHabitModal() {
    const form = document.getElementById("habitForm");
    form.reset();
    form.classList.remove("was-validated");
    document.getElementById("habitNameInput").classList.remove("is-invalid");
    document.getElementById("habitIdInput").value = "";
    document.getElementById("habitModalLabel").textContent = "Add New Habit";
    document.getElementById("saveHabitBtn").textContent = "Create Habit";
    document.getElementById("habitCategoryInput").value = "Learning & Growth";
    document.getElementById("habitTargetInput").value = "5";
    populateIconPicker("bi-check2-circle");
    habitModalInstance.show();
  }

  function openEditHabitModal(habitId) {
    const habit = Storage.getHabits().find((h) => h.id === habitId);
    if (!habit) return;

    const form = document.getElementById("habitForm");
    form.classList.remove("was-validated");
    document.getElementById("habitNameInput").classList.remove("is-invalid");

    document.getElementById("habitIdInput").value = habit.id;
    document.getElementById("habitNameInput").value = habit.name;
    document.getElementById("habitCategoryInput").value = habit.category;
    document.getElementById("habitTargetInput").value = String(habit.weeklyTarget || 5);
    document.getElementById("habitNotesInput").value = habit.notes || "";
    document.getElementById("habitModalLabel").textContent = "Edit Habit";
    document.getElementById("saveHabitBtn").textContent = "Save Changes";
    populateIconPicker(habit.icon || "bi-check2-circle");
    habitModalInstance.show();
  }

  function openDeleteHabitModal(habitId) {
    const habit = Storage.getHabits().find((h) => h.id === habitId);
    if (!habit) return;
    state.pendingDeleteId = habit.id;
    document.getElementById("deleteHabitName").textContent = `"${habit.name}"`;
    deleteModalInstance.show();
  }

  function bindEvents() {
    // Navigation links (sidebar, mobile offcanvas, brand link, quick action buttons)
    document.addEventListener("click", (e) => {
      const viewTrigger = e.target.closest("[data-view]");
      if (viewTrigger) {
        e.preventDefault();
        switchView(viewTrigger.dataset.view);
        return;
      }

      const navTarget = e.target.closest("[data-nav-target]");
      if (navTarget) {
        switchView(navTarget.dataset.navTarget);
        return;
      }

      // Icon picker inside Add/Edit modal
      const iconBtn = e.target.closest(".icon-pick-btn");
      if (iconBtn) {
        document.querySelectorAll(".icon-pick-btn").forEach((b) => b.classList.remove("active"));
        iconBtn.classList.add("active");
        document.getElementById("habitIconInput").value = iconBtn.dataset.icon;
        return;
      }

      // Category filter pills
      const catPill = e.target.closest("[data-cat-pill]");
      if (catPill) {
        state.categoryFilter = catPill.dataset.catPill;
        renderAll();
        return;
      }

      // Habit Card Actions
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) {
        const action = actionBtn.dataset.action;
        const habitId = actionBtn.dataset.habitId;

        if (action === "toggle" && habitId) {
          const result = Storage.toggleHabitCompletion(habitId, Storage.getTodayKey());
          renderAll();
          if (result.changed) {
            showToast(
              result.completed ? "Habit marked completed for today!" : "Habit completion undone.",
              result.completed ? "success" : "warning"
            );
          }
        } else if (action === "edit" && habitId) {
          openEditHabitModal(habitId);
        } else if (action === "delete" && habitId) {
          openDeleteHabitModal(habitId);
        } else if (action === "open-add") {
          openAddHabitModal();
        } else if (action === "restore-sample") {
          Storage.restoreSampleData();
          renderAll();
          showToast("Sample habits & history restored.", "primary");
        } else if (action === "clear-filters") {
          state.searchQuery = "";
          state.categoryFilter = "all";
          state.sortBy = "pending-first";
          renderAll();
        }
        return;
      }

      // Calendar Day Cell Selection
      const calDayBtn = e.target.closest("[data-date-key]");
      if (calDayBtn && !calDayBtn.disabled) {
        state.selectedDateKey = calDayBtn.dataset.dateKey;
        renderCalendarView();
        return;
      }

      // Calendar Day Inspector Toggle
      const calToggleBtn = e.target.closest("[data-cal-toggle]");
      if (calToggleBtn) {
        const hid = calToggleBtn.dataset.calToggle;
        const dKey = calToggleBtn.dataset.calDate;
        const result = Storage.toggleHabitCompletion(hid, dKey);
        renderAll();
        if (result.changed) {
          showToast(
            result.completed ? `Marked completed for ${dKey}.` : `Removed completion for ${dKey}.`,
            result.completed ? "success" : "warning"
          );
        }
      }
    });

    // Search, Filter, Sort inputs
    document.addEventListener("input", (e) => {
      if (e.target.classList.contains("habit-search-input")) {
        state.searchQuery = e.target.value;
        renderAll();
      }
    });

    document.addEventListener("change", (e) => {
      if (e.target.classList.contains("habit-category-filter")) {
        state.categoryFilter = e.target.value;
        renderAll();
      } else if (e.target.classList.contains("habit-sort-select")) {
        state.sortBy = e.target.value;
        renderAll();
      }
    });

    // Add Habit Buttons
    ["sidebarAddHabitBtn", "mobileAddHabitBtn", "navbarAddHabitBtn", "habitsViewAddBtn"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener("click", openAddHabitModal);
    });

    // Navbar Streak Pill
    const navStreakBtn = document.getElementById("navbarStreakBtn");
    if (navStreakBtn) {
      navStreakBtn.addEventListener("click", () => switchView("streaks"));
    }

    // Motivational Refresh
    const quoteBtn = document.getElementById("refreshQuoteBtn");
    if (quoteBtn) {
      quoteBtn.addEventListener("click", () => {
        state.quoteIndex = (state.quoteIndex + 1) % MOTIVATIONAL_QUOTES.length;
        renderMotivation(Analytics.computeDashboardMetrics());
      });
    }

    // Theme Toggle
    const themeBtn = document.getElementById("themeToggleBtn");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const current = Storage.getSettings().theme;
        const next = current === "dark" ? "light" : "dark";
        Storage.updateSettings({ theme: next });
        applyTheme(next);
        Analytics.renderCharts(Analytics.computeDashboardMetrics());
      });
    }

    // Add/Edit Habit Form Submit
    const habitForm = document.getElementById("habitForm");
    if (habitForm) {
      habitForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const nameInput = document.getElementById("habitNameInput");
        const nameVal = nameInput.value.trim();

        if (nameVal.length < 2) {
          nameInput.classList.add("is-invalid");
          nameInput.focus();
          return;
        }
        nameInput.classList.remove("is-invalid");

        const payload = {
          name: nameVal,
          category: document.getElementById("habitCategoryInput").value,
          weeklyTarget: Number(document.getElementById("habitTargetInput").value) || 5,
          icon: document.getElementById("habitIconInput").value || "bi-check2-circle",
          notes: document.getElementById("habitNotesInput").value.trim()
        };

        const editId = document.getElementById("habitIdInput").value;
        if (editId) {
          Storage.updateHabit(editId, payload);
          showToast(`Updated "${payload.name}".`, "primary");
        } else {
          Storage.addHabit(payload);
          showToast(`Added "${payload.name}" to your habits!`, "success");
        }

        habitModalInstance.hide();
        renderAll();
      });
    }

    // Confirm Delete
    const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");
    if (confirmDeleteBtn) {
      confirmDeleteBtn.addEventListener("click", () => {
        if (!state.pendingDeleteId) return;
        const habit = Storage.getHabits().find((h) => h.id === state.pendingDeleteId);
        Storage.deleteHabit(state.pendingDeleteId);
        state.pendingDeleteId = null;
        deleteModalInstance.hide();
        renderAll();
        showToast(
          habit ? `Deleted "${habit.name}" and its tracking records.` : "Habit deleted.",
          "danger"
        );
      });
    }

    // Calendar Month Navigation
    document.getElementById("calPrevMonthBtn").addEventListener("click", () => {
      state.calendarMonth--;
      if (state.calendarMonth < 0) {
        state.calendarMonth = 11;
        state.calendarYear--;
      }
      renderCalendarView();
    });

    document.getElementById("calNextMonthBtn").addEventListener("click", () => {
      state.calendarMonth++;
      if (state.calendarMonth > 11) {
        state.calendarMonth = 0;
        state.calendarYear++;
      }
      renderCalendarView();
    });

    document.getElementById("calTodayBtn").addEventListener("click", () => {
      const now = new Date();
      state.calendarYear = now.getFullYear();
      state.calendarMonth = now.getMonth();
      state.selectedDateKey = Storage.getTodayKey();
      renderCalendarView();
    });

    // Weekly Goal Modal Controls
    const weeklyGoalModalEl = document.getElementById("weeklyGoalModal");
    if (weeklyGoalModalEl) {
      weeklyGoalModalEl.addEventListener("show.bs.modal", () => {
        document.getElementById("weeklyGoalInput").value = Storage.getSettings().weeklyGoal || 25;
        state.clearConfirmArmed = false;
        const clearBtn = document.getElementById("clearAllDataBtn");
        if (clearBtn) {
          clearBtn.innerHTML = `<i class="bi bi-exclamation-triangle me-1"></i>Clear All Data`;
          clearBtn.classList.remove("btn-danger", "text-white");
          clearBtn.classList.add("btn-outline-danger");
        }
      });
    }

    document.getElementById("goalDecrementBtn").addEventListener("click", () => {
      const inp = document.getElementById("weeklyGoalInput");
      inp.value = Math.max(1, (Number(inp.value) || 1) - 1);
    });

    document.getElementById("goalIncrementBtn").addEventListener("click", () => {
      const inp = document.getElementById("weeklyGoalInput");
      inp.value = Math.min(200, (Number(inp.value) || 1) + 1);
    });

    document.getElementById("weeklyGoalForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = Math.min(200, Math.max(1, Number(document.getElementById("weeklyGoalInput").value) || 25));
      Storage.updateSettings({ weeklyGoal: val });
      weeklyGoalModalInstance.hide();
      renderAll();
      showToast(`Weekly goal updated to ${val} check-ins.`, "success");
    });

    document.getElementById("restoreSampleDataBtn").addEventListener("click", () => {
      Storage.restoreSampleData();
      weeklyGoalModalInstance.hide();
      renderAll();
      showToast("Sample habits and 12-day history restored.", "primary");
    });

    document.getElementById("clearAllDataBtn").addEventListener("click", (e) => {
      const btn = e.currentTarget;
      if (!state.clearConfirmArmed) {
        state.clearConfirmArmed = true;
        btn.innerHTML = `<i class="bi bi-check2 me-1"></i>Click Again to Confirm`;
        btn.classList.remove("btn-outline-danger");
        btn.classList.add("btn-danger", "text-white");
        return;
      }
      state.clearConfirmArmed = false;
      Storage.clearAllData();
      weeklyGoalModalInstance.hide();
      renderAll();
      showToast("All habits and completion history cleared.", "danger");
    });
  }

  function init() {
    Storage.initStorage();

    habitModalInstance = new bootstrap.Modal(document.getElementById("habitModal"));
    deleteModalInstance = new bootstrap.Modal(document.getElementById("deleteModal"));
    weeklyGoalModalInstance = new bootstrap.Modal(document.getElementById("weeklyGoalModal"));

    const settings = Storage.getSettings();
    applyTheme(settings.theme);

    populateCategoryControls();
    populateIconPicker();
    bindEvents();
    renderAll();

    // Support initial hash route if valid
    const hashView = window.location.hash.replace("#", "").toLowerCase();
    if (VIEW_TITLES[hashView]) {
      switchView(hashView);
    } else {
      switchView("dashboard");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
