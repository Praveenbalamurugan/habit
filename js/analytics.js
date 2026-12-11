(function (global) {
  "use strict";

  const chartInstances = {
    dashboardWeekly: null,
    analyticsWeekly: null,
    analyticsMonthly: null,
    analyticsCategory: null
  };

  function getValidDayCount(dateKey, habitIdsSet, completions) {
    const arr = Array.isArray(completions[dateKey]) ? completions[dateKey] : [];
    let count = 0;
    const seen = new Set();
    for (const id of arr) {
      if (habitIdsSet.has(id) && !seen.has(id)) {
        seen.add(id);
        count++;
      }
    }
    return count;
  }

  function getWeekRange(referenceDate = new Date()) {
    const day = referenceDate.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = global.HabitFlowStorage.addDays(referenceDate, diffToMonday);
    const dates = [];
    for (let i = 0; i < 7; i++) {
      dates.push(global.HabitFlowStorage.formatDateKey(global.HabitFlowStorage.addDays(monday, i)));
    }
    return dates;
  }

  function getHabitWeeklyCount(habitId, completions, referenceDate = new Date()) {
    const weekDates = getWeekRange(referenceDate);
    let count = 0;
    for (const key of weekDates) {
      if (Array.isArray(completions[key]) && completions[key].includes(habitId)) {
        count++;
      }
    }
    return count;
  }

  function calculateHabitStreaks(habitId, completions) {
    const Storage = global.HabitFlowStorage;
    const today = new Date();
    const todayKey = Storage.formatDateKey(today);
    const yesterdayKey = Storage.formatDateKey(Storage.addDays(today, -1));

    const completedDates = Object.keys(completions)
      .filter((k) => Array.isArray(completions[k]) && completions[k].includes(habitId))
      .sort();

    const dateSet = new Set(completedDates);

    // Current streak: alive if completed today or yesterday
    let current = 0;
    let cursor = null;
    if (dateSet.has(todayKey)) {
      cursor = today;
    } else if (dateSet.has(yesterdayKey)) {
      cursor = Storage.addDays(today, -1);
    }

    while (cursor && dateSet.has(Storage.formatDateKey(cursor))) {
      current++;
      cursor = Storage.addDays(cursor, -1);
    }

    // Longest streak across all history
    let longest = 0;
    let run = 0;
    let prevDate = null;

    for (const dateKey of completedDates) {
      const d = Storage.parseDateKey(dateKey);
      if (prevDate) {
        const diffDays = Math.round((d - prevDate) / (1000 * 60 * 60 * 24));
        run = diffDays === 1 ? run + 1 : 1;
      } else {
        run = 1;
      }
      if (run > longest) longest = run;
      prevDate = d;
    }

    return {
      current,
      longest,
      total: completedDates.length
    };
  }

  function calculateOverallStreaks(habits, completions) {
    const Storage = global.HabitFlowStorage;
    const habitIdsSet = new Set(habits.map((h) => h.id));
    const today = new Date();
    const todayKey = Storage.formatDateKey(today);
    const yesterdayKey = Storage.formatDateKey(Storage.addDays(today, -1));

    const activeDates = [];
    let totalCheckins = 0;
    let perfectDays = 0;

    Object.keys(completions)
      .sort()
      .forEach((dateKey) => {
        const count = getValidDayCount(dateKey, habitIdsSet, completions);
        if (count > 0) {
          activeDates.push(dateKey);
          totalCheckins += count;
          if (habits.length > 0 && count >= habits.length) {
            perfectDays++;
          }
        }
      });

    const activeSet = new Set(activeDates);

    let current = 0;
    let cursor = null;
    if (activeSet.has(todayKey)) {
      cursor = today;
    } else if (activeSet.has(yesterdayKey)) {
      cursor = Storage.addDays(today, -1);
    }

    while (cursor && activeSet.has(Storage.formatDateKey(cursor))) {
      current++;
      cursor = Storage.addDays(cursor, -1);
    }

    let longest = 0;
    let run = 0;
    let prevDate = null;
    for (const dateKey of activeDates) {
      const d = Storage.parseDateKey(dateKey);
      if (prevDate) {
        const diffDays = Math.round((d - prevDate) / (1000 * 60 * 60 * 24));
        run = diffDays === 1 ? run + 1 : 1;
      } else {
        run = 1;
      }
      if (run > longest) longest = run;
      prevDate = d;
    }

    return {
      current,
      longest,
      totalCheckins,
      perfectDays,
      activeDaysCount: activeDates.length
    };
  }

  function computeDashboardMetrics() {
    const Storage = global.HabitFlowStorage;
    const habits = Storage.getHabits();
    const completions = Storage.getCompletions();
    const settings = Storage.getSettings();
    const habitIdsSet = new Set(habits.map((h) => h.id));
    const today = new Date();
    const todayKey = Storage.getTodayKey();

    const totalHabits = habits.length;
    const completedToday = getValidDayCount(todayKey, habitIdsSet, completions);
    const pendingToday = Math.max(0, totalHabits - completedToday);
    const dailyPercent = totalHabits > 0 ? Math.round((completedToday / totalHabits) * 100) : 0;

    // Weekly Goal (Mon-Sun)
    const currentWeekDates = getWeekRange(today);
    let weekCheckins = 0;
    for (const key of currentWeekDates) {
      weekCheckins += getValidDayCount(key, habitIdsSet, completions);
    }
    const weeklyGoal = Math.max(1, Number(settings.weeklyGoal) || 25);
    const weeklyGoalPercent = Math.min(100, Math.round((weekCheckins / weeklyGoal) * 100));

    // Rolling 7 days series
    const last7Days = [];
    let sum7Completed = 0;
    for (let i = 6; i >= 0; i--) {
      const d = Storage.addDays(today, -i);
      const key = Storage.formatDateKey(d);
      const count = getValidDayCount(key, habitIdsSet, completions);
      sum7Completed += count;
      const rate = totalHabits > 0 ? Math.round((count / totalHabits) * 100) : 0;
      last7Days.push({
        dateKey: key,
        shortLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
        fullLabel: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        completed: count,
        total: totalHabits,
        rate
      });
    }
    const weeklyAverageRate = totalHabits > 0
      ? Math.round((sum7Completed / (7 * totalHabits)) * 100)
      : 0;

    // Rolling 30 days series
    const last30Days = [];
    let sum30Completed = 0;
    for (let i = 29; i >= 0; i--) {
      const d = Storage.addDays(today, -i);
      const key = Storage.formatDateKey(d);
      const count = getValidDayCount(key, habitIdsSet, completions);
      sum30Completed += count;
      const rate = totalHabits > 0 ? Math.round((count / totalHabits) * 100) : 0;
      last30Days.push({
        dateKey: key,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        completed: count,
        total: totalHabits,
        rate
      });
    }
    const monthlyAverageRate = totalHabits > 0
      ? Math.round((sum30Completed / (30 * totalHabits)) * 100)
      : 0;

    // Overall completion rate across active span (earliest completion or 14 days, up to today)
    const overallStreaks = calculateOverallStreaks(habits, completions);
    const allDatesSorted = Object.keys(completions).sort();
    let spanDays = 1;
    if (allDatesSorted.length > 0) {
      const earliest = Storage.parseDateKey(allDatesSorted[0]);
      spanDays = Math.max(1, Math.round((today - earliest) / (1000 * 60 * 60 * 24)) + 1);
    }
    const overallCompletionRate = totalHabits > 0
      ? Math.min(100, Math.round((overallStreaks.totalCheckins / (spanDays * totalHabits)) * 100))
      : 0;

    // Category breakdown (all-time valid completions)
    const categoryCounts = {};
    Object.keys(Storage.CATEGORIES).forEach((cat) => {
      categoryCounts[cat] = 0;
    });
    const habitCategoryMap = new Map(habits.map((h) => [h.id, h.category]));
    Object.keys(completions).forEach((dateKey) => {
      const arr = Array.isArray(completions[dateKey]) ? completions[dateKey] : [];
      const unique = new Set(arr);
      unique.forEach((hid) => {
        const cat = habitCategoryMap.get(hid);
        if (cat && categoryCounts[cat] !== undefined) {
          categoryCounts[cat]++;
        }
      });
    });

    // Per-habit performance ranking (last 30 days)
    const last30Keys = last30Days.map((d) => d.dateKey);
    const habitPerformances = habits.map((habit) => {
      const streak = calculateHabitStreaks(habit.id, completions);
      let completedLast30 = 0;
      for (const k of last30Keys) {
        if (Array.isArray(completions[k]) && completions[k].includes(habit.id)) {
          completedLast30++;
        }
      }
      const rate30 = Math.round((completedLast30 / 30) * 100);
      const weeklyDone = getHabitWeeklyCount(habit.id, completions, today);
      return {
        habit,
        rate30,
        completedLast30,
        weeklyDone,
        currentStreak: streak.current,
        longestStreak: streak.longest,
        totalCompletions: streak.total
      };
    }).sort((a, b) => {
      if (b.rate30 !== a.rate30) return b.rate30 - a.rate30;
      if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
      return b.totalCompletions - a.totalCompletions;
    });

    // Achievement Badges
    const badges = [
      {
        id: "first_step",
        title: "First Step",
        description: "Complete your very first habit check-in.",
        icon: "bi-flag-fill",
        colorClass: "bg-success-subtle text-success",
        unlocked: overallStreaks.totalCheckins >= 1,
        progress: Math.min(1, overallStreaks.totalCheckins),
        target: 1
      },
      {
        id: "three_day_spark",
        title: "3-Day Spark",
        description: "Maintain a 3-day consecutive completion streak.",
        icon: "bi-lightning-charge-fill",
        colorClass: "bg-warning-subtle text-warning",
        unlocked: overallStreaks.longest >= 3,
        progress: Math.min(3, overallStreaks.longest),
        target: 3
      },
      {
        id: "week_warrior",
        title: "7-Day Warrior",
        description: "Reach a 7-day consecutive habit streak.",
        icon: "bi-fire",
        colorClass: "bg-danger-subtle text-danger",
        unlocked: overallStreaks.longest >= 7,
        progress: Math.min(7, overallStreaks.longest),
        target: 7
      },
      {
        id: "two_week_momentum",
        title: "14-Day Momentum",
        description: "Keep your streak alive for 14 straight days.",
        icon: "bi-rocket-takeoff-fill",
        colorClass: "bg-primary-subtle text-primary",
        unlocked: overallStreaks.longest >= 14,
        progress: Math.min(14, overallStreaks.longest),
        target: 14
      },
      {
        id: "monthly_master",
        title: "30-Day Master",
        description: "Achieve an extraordinary 30-day streak.",
        icon: "bi-gem",
        colorClass: "bg-info-subtle text-info",
        unlocked: overallStreaks.longest >= 30,
        progress: Math.min(30, overallStreaks.longest),
        target: 30
      },
      {
        id: "perfect_day",
        title: "Perfect Day",
        description: "Complete 100% of your habits in a single day.",
        icon: "bi-stars",
        colorClass: "bg-warning-subtle text-warning",
        unlocked: overallStreaks.perfectDays >= 1,
        progress: Math.min(1, overallStreaks.perfectDays),
        target: 1
      },
      {
        id: "weekly_goal_crusher",
        title: "Goal Crusher",
        description: "Hit 100% of your weekly check-in goal.",
        icon: "bi-trophy-fill",
        colorClass: "bg-success-subtle text-success",
        unlocked: weekCheckins >= weeklyGoal,
        progress: Math.min(weeklyGoal, weekCheckins),
        target: weeklyGoal
      },
      {
        id: "fifty_club",
        title: "50 Check-ins Club",
        description: "Log 50 total habit completions.",
        icon: "bi-award-fill",
        colorClass: "bg-primary-subtle text-primary",
        unlocked: overallStreaks.totalCheckins >= 50,
        progress: Math.min(50, overallStreaks.totalCheckins),
        target: 50
      }
    ];

    return {
      totalHabits,
      completedToday,
      pendingToday,
      dailyPercent,
      weekCheckins,
      weeklyGoal,
      weeklyGoalPercent,
      last7Days,
      weeklyAverageRate,
      sum7Completed,
      last30Days,
      monthlyAverageRate,
      sum30Completed,
      overallCompletionRate,
      overallStreaks,
      categoryCounts,
      habitPerformances,
      badges
    };
  }

  function getChartThemeColors() {
    const isDark = document.documentElement.getAttribute("data-bs-theme") === "dark";
    return {
      text: isDark ? "#cbd5e1" : "#475569",
      grid: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.07)",
      tooltipBg: isDark ? "#1e293b" : "#0f172a",
      primary: isDark ? "#818cf8" : "#4f46e5",
      primaryFill: isDark ? "rgba(129, 140, 248, 0.2)" : "rgba(79, 70, 229, 0.16)",
      success: "#10b981",
      successFill: "rgba(16, 185, 129, 0.18)"
    };
  }

  function destroyChart(key) {
    if (chartInstances[key]) {
      chartInstances[key].destroy();
      chartInstances[key] = null;
    }
  }

  function renderCharts(metrics) {
    if (typeof global.Chart === "undefined") return;
    const colors = getChartThemeColors();

    // 1. Dashboard Weekly Bar Chart
    const dashCanvas = document.getElementById("dashboardWeeklyChart");
    if (dashCanvas) {
      destroyChart("dashboardWeekly");
      chartInstances.dashboardWeekly = new Chart(dashCanvas, {
        type: "bar",
        data: {
          labels: metrics.last7Days.map((d) => d.shortLabel),
          datasets: [
            {
              label: "Completion Rate (%)",
              data: metrics.last7Days.map((d) => d.rate),
              backgroundColor: metrics.last7Days.map((d, idx) =>
                idx === metrics.last7Days.length - 1 ? colors.success : colors.primary
              ),
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 36
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: colors.tooltipBg,
              callbacks: {
                afterLabel: (ctx) => {
                  const day = metrics.last7Days[ctx.dataIndex];
                  return `Completed: ${day.completed} / ${day.total} habits`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              max: 100,
              ticks: { color: colors.text, callback: (v) => v + "%" },
              grid: { color: colors.grid }
            },
            x: {
              ticks: { color: colors.text },
              grid: { display: false }
            }
          }
        }
      });
    }

    // 2. Analytics Weekly Chart (Combined bar + count tooltip)
    const anaWeeklyCanvas = document.getElementById("analyticsWeeklyChart");
    if (anaWeeklyCanvas) {
      destroyChart("analyticsWeekly");
      chartInstances.analyticsWeekly = new Chart(anaWeeklyCanvas, {
        type: "bar",
        data: {
          labels: metrics.last7Days.map((d) => `${d.shortLabel} (${d.fullLabel})`),
          datasets: [
            {
              label: "Habits Completed",
              data: metrics.last7Days.map((d) => d.completed),
              backgroundColor: colors.primary,
              borderRadius: 8,
              maxBarThickness: 38
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: colors.tooltipBg,
              callbacks: {
                afterLabel: (ctx) => {
                  const day = metrics.last7Days[ctx.dataIndex];
                  return `Daily Rate: ${day.rate}%`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              suggestedMax: Math.max(5, metrics.totalHabits),
              ticks: { stepSize: 1, color: colors.text },
              grid: { color: colors.grid }
            },
            x: {
              ticks: { color: colors.text, maxRotation: 0, autoSkip: true },
              grid: { display: false }
            }
          }
        }
      });
    }

    // 3. Analytics Monthly 30-Day Line Chart
    const anaMonthlyCanvas = document.getElementById("analyticsMonthlyChart");
    if (anaMonthlyCanvas) {
      destroyChart("analyticsMonthly");
      chartInstances.analyticsMonthly = new Chart(anaMonthlyCanvas, {
        type: "line",
        data: {
          labels: metrics.last30Days.map((d) => d.label),
          datasets: [
            {
              label: "Daily Completion %",
              data: metrics.last30Days.map((d) => d.rate),
              borderColor: colors.success,
              backgroundColor: colors.successFill,
              fill: true,
              tension: 0.35,
              pointRadius: 2.5,
              pointHoverRadius: 5
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: colors.tooltipBg,
              callbacks: {
                afterLabel: (ctx) => {
                  const day = metrics.last30Days[ctx.dataIndex];
                  return `Completed: ${day.completed} / ${day.total}`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              max: 100,
              ticks: { color: colors.text, callback: (v) => v + "%" },
              grid: { color: colors.grid }
            },
            x: {
              ticks: { color: colors.text, maxTicksLimit: 8 },
              grid: { display: false }
            }
          }
        }
      });
    }

    // 4. Category Doughnut Chart
    const anaCatCanvas = document.getElementById("analyticsCategoryChart");
    if (anaCatCanvas) {
      destroyChart("analyticsCategory");
      const Storage = global.HabitFlowStorage;
      const categories = Object.keys(Storage.CATEGORIES);
      const values = categories.map((c) => metrics.categoryCounts[c] || 0);
      const palette = categories.map((c) => Storage.CATEGORIES[c].color);
      const hasAny = values.some((v) => v > 0);

      chartInstances.analyticsCategory = new Chart(anaCatCanvas, {
        type: "doughnut",
        data: {
          labels: hasAny ? categories : ["No completions yet"],
          datasets: [
            {
              data: hasAny ? values : [1],
              backgroundColor: hasAny ? palette : ["rgba(148, 163, 184, 0.25)"],
              borderWidth: 0,
              hoverOffset: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                color: colors.text,
                padding: 14,
                usePointStyle: true,
                pointStyle: "circle"
              }
            }
          }
        }
      });
    }
  }

  global.HabitFlowAnalytics = {
    getWeekRange,
    getHabitWeeklyCount,
    calculateHabitStreaks,
    calculateOverallStreaks,
    computeDashboardMetrics,
    renderCharts
  };
})(window);
