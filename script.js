const STORAGE_KEY = "LIFE_RPG_V1";

const DEFAULT_CATEGORIES = [
  "🍔 Харчування", "🚗 Транспорт", "🏠 Житло", "🛍️ Покупки",
  "💊 Здоров'я", "🎮 Розваги", "📱 Зв'язок", "📦 Інше"
];

const BODY_PHYSIQUES = {
  average: "Середня статура",
  lean: "Струнка статура",
  athletic: "Атлетична статура",
  muscular: "М'язиста статура",
  highlyMuscular: "Дуже м'язиста статура"
};

function createDefaultBodyRpg() {
  return {
    profile: {
      heightCm: null,
      startingWeight: null,
      targetWeight: null,
      waistCm: null,
      startingWaistCm: null,
      targetWaistCm: null,
      physique: "average",
      trackingStart: "",
      weeklyWorkoutGoal: 3
    },
    measurements: [],
    xp: 0,
    xpHistory: [],
    awardedTrackingDates: [],
    lifetimeMeasurements: 0,
    workoutQuestIds: [],
    unlockedAchievements: [],
    unlockedMilestones: []
  };
}

function createDefaultFamilyRpg() {
  return {
    tasks: [],
    goals: [],
    xp: 0,
    xpHistory: [],
    taskClaims: [],
    completionHistory: [],
    unlockedAchievements: [],
    lifetimeCreated: 0
  };
}

function createDefaultHabitRpg() {
  return {
    habits: [
      { id: "legacy-checkin", legacyDailyKey: "checkin", name: "Відмітити день", icon: "🌱", category: "Продуктивність" },
      { id: "legacy-morning", legacyDailyKey: "morning", name: "Ранкова легка зарядка", icon: "🏃", category: "Ранкові звички" },
      { id: "legacy-evening", legacyDailyKey: "evening", name: "Вечірня легка зарядка", icon: "🧘", category: "Вечірні звички" }
    ].map(habit => ({
      ...habit,
      rewardKey: habit.name.toLocaleLowerCase("uk-UA"),
      description: "",
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      scheduleHistory: [{ effectiveFrom: todayKey(), weekdays: [0, 1, 2, 3, 4, 5, 6] }],
      createdDate: todayKey(),
      paused: false,
      pausePeriods: [],
      reminderEnabled: false,
      reminderTime: "20:00"
    })),
    completions: [],
    milestoneClaims: [],
    challengeClaims: [],
    challenges: [],
    legacyDailyHabitsImported: false
  };
}

const defaultData = {
  earned: 0,
  balance: 0,
  xpTransactions: [],
  xpClaims: [],
  xpWalletMigration: {
    bodyHistoryCredited: false,
    migratedBodyXP: 0,
    unreconciledBodyXP: 0,
    legacyLedgerInitialized: false
  },
  quests: [],
  done: [],
  daily: {},
  debts: [],
  payments: [],
  purchases: [],
  customShopItems: [],
  incomes: [],
  expenses: [],
  loans: [],
  expenseCategories: [...DEFAULT_CATEGORIES],
  target: 6000,
  capitalXPLevel: null,
  bodyRpg: createDefaultBodyRpg(),
  familyRpg: createDefaultFamilyRpg(),
  habitRpg: createDefaultHabitRpg()
};

let storageLoadError = null;
let data;

function normalizeBodyRpg(value) {
  const defaults = createDefaultBodyRpg();
  if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;

  const profile = value.profile && typeof value.profile === "object" && !Array.isArray(value.profile)
    ? value.profile
    : {};
  const physique = Object.prototype.hasOwnProperty.call(BODY_PHYSIQUES, profile.physique)
    ? profile.physique
    : "average";
  const measurements = Array.isArray(value.measurements)
    ? value.measurements.filter(item =>
      item && typeof item.id === "string" && typeof item.date === "string" &&
      !Number.isNaN(new Date(item.date).getTime()) &&
      Number.isFinite(Number(item.weight)) && Number(item.weight) > 0
    )
    : [];
  const xpHistory = Array.isArray(value.xpHistory)
    ? value.xpHistory.filter(item =>
      item && typeof item.id === "string" && Number.isFinite(Number(item.amount)) &&
      Number(item.amount) > 0
    )
    : [];
  const cleanStringArray = items => Array.isArray(items)
    ? [...new Set(items.filter(item => typeof item === "string"))]
    : [];
  const optionalNumber = item => Number.isFinite(Number(item)) && Number(item) > 0 ? Number(item) : null;

  return {
    profile: {
      heightCm: optionalNumber(profile.heightCm),
      startingWeight: optionalNumber(profile.startingWeight),
      targetWeight: optionalNumber(profile.targetWeight),
      waistCm: optionalNumber(profile.waistCm),
      startingWaistCm: optionalNumber(profile.startingWaistCm),
      targetWaistCm: optionalNumber(profile.targetWaistCm),
      physique,
      trackingStart: typeof profile.trackingStart === "string" ? profile.trackingStart : "",
      weeklyWorkoutGoal: Number.isInteger(Number(profile.weeklyWorkoutGoal)) &&
        Number(profile.weeklyWorkoutGoal) > 0
        ? Math.min(21, Number(profile.weeklyWorkoutGoal))
        : defaults.profile.weeklyWorkoutGoal
    },
    measurements,
    xp: Number.isFinite(Number(value.xp)) ? Math.max(0, Number(value.xp)) : 0,
    xpHistory,
    awardedTrackingDates: cleanStringArray(value.awardedTrackingDates),
    lifetimeMeasurements: Number.isInteger(Number(value.lifetimeMeasurements))
      ? Math.max(measurements.length, Number(value.lifetimeMeasurements))
      : measurements.length,
    workoutQuestIds: cleanStringArray(value.workoutQuestIds),
    unlockedAchievements: cleanStringArray(value.unlockedAchievements),
    unlockedMilestones: cleanStringArray(value.unlockedMilestones)
  };
}

function normalizeFamilyRpg(value) {
  const defaults = createDefaultFamilyRpg();
  if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;

  const stringValue = (item, fallback = "") =>
    typeof item === "string" ? item.slice(0, 500) : fallback;
  const tasks = Array.isArray(value.tasks)
    ? value.tasks.filter(item =>
      item && typeof item.id === "string" && typeof item.title === "string"
    ).map(item => ({
      id: item.id,
      title: stringValue(item.title).trim(),
      description: stringValue(item.description),
      category: ["home", "shopping", "cats", "rest", "health", "other"].includes(item.category)
        ? item.category
        : "other",
      assignee: ["me", "partner", "together"].includes(item.assignee) ? item.assignee : "me",
      priority: ["low", "normal", "high", "epic"].includes(item.priority) ? item.priority : "normal",
      dueDate: stringValue(item.dueDate),
      createdAt: stringValue(item.createdAt, new Date().toISOString()),
      completedAt: item.completedAt ? stringValue(item.completedAt) : null
    })).filter(item => item.title)
    : [];
  const goals = Array.isArray(value.goals)
    ? value.goals.filter(item => item && typeof item.id === "string" && typeof item.title === "string")
      .map(item => ({
        id: item.id,
        title: stringValue(item.title).trim(),
        description: stringValue(item.description),
        targetDate: stringValue(item.targetDate),
        progress: Math.max(0, Number(item.progress) || 0),
        target: Math.max(1, Number(item.target) || 1),
        createdAt: stringValue(item.createdAt, new Date().toISOString()),
        completedAt: item.completedAt ? stringValue(item.completedAt) : null
      })).filter(item => item.title)
    : [];
  const xpHistory = Array.isArray(value.xpHistory)
    ? value.xpHistory.filter(item =>
      item && typeof item.id === "string" && Number.isFinite(Number(item.amount)) &&
      Number(item.amount) > 0
    ).map(item => ({
      id: item.id,
      amount: Number(item.amount),
      label: stringValue(item.label, "Сімейне завдання"),
      date: stringValue(item.date, new Date().toISOString())
    }))
    : [];
  const completionHistory = Array.isArray(value.completionHistory)
    ? value.completionHistory.filter(item =>
      item && typeof item.id === "string" && typeof item.title === "string" &&
      typeof item.completedAt === "string" && !Number.isNaN(new Date(item.completedAt).getTime())
    ).map(item => ({
      id: item.id,
      title: stringValue(item.title).trim(),
      assignee: ["me", "partner", "together"].includes(item.assignee) ? item.assignee : "me",
      category: ["home", "shopping", "cats", "rest", "health", "other"].includes(item.category)
        ? item.category
        : "other",
      priority: ["low", "normal", "high", "epic"].includes(item.priority) ? item.priority : "normal",
      completedAt: item.completedAt,
      xp: Math.max(0, Number(item.xp) || 0)
    })).filter(item => item.title)
    : [];

  return {
    tasks,
    goals,
    xp: Number.isFinite(Number(value.xp)) ? Math.max(0, Number(value.xp)) : 0,
    xpHistory,
    taskClaims: Array.isArray(value.taskClaims)
      ? [...new Set(value.taskClaims.filter(item => typeof item === "string"))]
      : [],
    completionHistory,
    unlockedAchievements: Array.isArray(value.unlockedAchievements)
      ? [...new Set(value.unlockedAchievements.filter(item => typeof item === "string"))]
      : [],
    lifetimeCreated: Math.max(
      new Set([...tasks.map(item => item.id), ...completionHistory.map(item => item.id)]).size,
      Number.isInteger(Number(value.lifetimeCreated)) ? Number(value.lifetimeCreated) : tasks.length
    )
  };
}

const HABIT_CATEGORIES = ["Здоров’я", "Спорт", "Продуктивність", "Ранкові звички", "Вечірні звички", "Особистий розвиток", "Інше"];
const HABIT_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const isDateKey = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(new Date(`${value}T12:00:00`).getTime());
const cleanDateKeys = values => Array.isArray(values) ? [...new Set(values.filter(isDateKey))] : [];
const cleanUniqueStrings = values => Array.isArray(values)
  ? [...new Set(values.filter(value => typeof value === "string" && value.trim()))]
  : [];
const validWeekdays = values => [...new Set(Array.isArray(values)
  ? values.filter(value => Number.isInteger(value) && HABIT_WEEKDAYS.includes(value))
  : [])].sort((a, b) => a - b);

function normalizeHabitRpg(value) {
  const defaults = createDefaultHabitRpg();
  if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;
  const habits = Array.isArray(value.habits) ? value.habits.filter(habit =>
    habit && typeof habit.id === "string" && habit.id &&
    typeof habit.name === "string" && habit.name.trim()
  ).map(habit => {
    const weekdays = validWeekdays(habit.weekdays);
    const createdDate = isDateKey(habit.createdDate) ? habit.createdDate : todayKey();
    const scheduleHistory = Array.isArray(habit.scheduleHistory)
      ? habit.scheduleHistory.filter(item => item && isDateKey(item.effectiveFrom))
        .map(item => ({ effectiveFrom: item.effectiveFrom, weekdays: validWeekdays(item.weekdays) }))
        .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
      : [];
    if (!scheduleHistory.length) {
      scheduleHistory.push({
        effectiveFrom: createdDate,
        weekdays: weekdays.length ? weekdays : [...HABIT_WEEKDAYS]
      });
    }
    return {
      id: habit.id,
      rewardKey: typeof habit.rewardKey === "string" && habit.rewardKey
        ? habit.rewardKey
        : habit.name.trim().toLocaleLowerCase("uk-UA").replace(/\s+/g, " "),
      legacyDailyKey: ["checkin", "morning", "evening"].includes(habit.legacyDailyKey)
        ? habit.legacyDailyKey
        : "",
      name: habit.name.trim().slice(0, 100),
      description: typeof habit.description === "string" ? habit.description.slice(0, 500) : "",
      icon: typeof habit.icon === "string" && habit.icon.length <= 8 ? habit.icon : "🌱",
      category: HABIT_CATEGORIES.includes(habit.category) ? habit.category : "Інше",
      weekdays: weekdays.length ? weekdays : [...HABIT_WEEKDAYS],
      scheduleHistory,
      createdDate,
      paused: Boolean(habit.paused),
      pausePeriods: Array.isArray(habit.pausePeriods)
        ? habit.pausePeriods.filter(period => period && isDateKey(period.startDate) &&
          (!period.endDate || isDateKey(period.endDate)))
          .map(period => ({ startDate: period.startDate, endDate: period.endDate || "" }))
        : [],
      reminderEnabled: Boolean(habit.reminderEnabled),
      reminderTime: typeof habit.reminderTime === "string" && /^\d{2}:\d{2}$/.test(habit.reminderTime)
        ? habit.reminderTime
        : "20:00"
    };
  }) : [];
  const completions = Array.isArray(value.completions)
    ? value.completions.filter(item => item && typeof item.habitId === "string" &&
      typeof item.habitRewardKey === "string" && isDateKey(item.date))
      .map(item => ({
        id: typeof item.id === "string" ? item.id : `${item.habitId}:${item.date}`,
        habitId: item.habitId,
        habitRewardKey: item.habitRewardKey,
        name: typeof item.name === "string" ? item.name.slice(0, 100) : "Звичка",
        date: item.date,
        completedAt: typeof item.completedAt === "string" ? item.completedAt : `${item.date}T12:00:00`,
        weekdays: validWeekdays(item.weekdays)
      }))
    : [];
  const challenges = Array.isArray(value.challenges)
    ? value.challenges.filter(item => item && typeof item.id === "string" &&
      typeof item.habitRewardKey === "string" && Number.isInteger(Number(item.targetDays)) &&
      Number(item.targetDays) >= 1 && isDateKey(item.startedDate))
      .map(item => ({
        id: item.id,
        habitId: typeof item.habitId === "string" ? item.habitId : "",
        habitRewardKey: item.habitRewardKey,
        targetDays: Number(item.targetDays),
        startedDate: item.startedDate,
        completedDate: isDateKey(item.completedDate) ? item.completedDate : "",
        xpAwarded: Math.max(0, Number(item.xpAwarded) || 0)
      }))
    : [];
  return {
    habits,
    completions,
    milestoneClaims: cleanUniqueStrings(value.milestoneClaims),
    challengeClaims: cleanUniqueStrings(value.challengeClaims),
    challenges,
    legacyDailyHabitsImported: Boolean(value.legacyDailyHabitsImported)
  };
}

function migrateLegacyDailyHabits(target, legacyDaily = {}) {
  const habitRpg = target.habitRpg;
  if (habitRpg.legacyDailyHabitsImported) return false;
  for (const habit of habitRpg.habits.filter(item => item.legacyDailyKey)) {
    const dates = Object.entries(legacyDaily)
      .filter(([date, day]) => isDateKey(date) && day?.[habit.legacyDailyKey] === true)
      .map(([date]) => date).sort();
    if (dates.length) {
      habit.createdDate = dates[0];
      habit.scheduleHistory = [{ effectiveFrom: dates[0], weekdays: [...HABIT_WEEKDAYS] }];
      for (const date of dates) {
        if (habitRpg.completions.some(item => item.habitId === habit.id && item.date === date)) continue;
        habitRpg.completions.push({
          id: `${habit.id}:${date}`,
          habitId: habit.id,
          habitRewardKey: habit.rewardKey,
          name: habit.name,
          date,
          completedAt: `${date}T12:00:00`,
          weekdays: [...HABIT_WEEKDAYS]
        });
      }
    }

    const completedDates = dates;
    let longest = 0;
    let run = 0;
    let previous = "";
    for (const date of completedDates) {
      const consecutive = previous && localDateKey(shiftDate(dateFromKey(previous), 1)) === date;
      run = consecutive ? run + 1 : 1;
      longest = Math.max(longest, run);
      previous = date;
    }
    for (let days = 7; days <= longest; days += 7) {
      const claimKey = habitStreakClaimKey(habit.rewardKey, days);
      if (!habitRpg.milestoneClaims.includes(claimKey)) habitRpg.milestoneClaims.push(claimKey);
      const xpClaim = `habit:${claimKey}`;
      if (!target.xpClaims.includes(xpClaim)) target.xpClaims.push(xpClaim);
    }
  }
  habitRpg.legacyDailyHabitsImported = true;
  return true;
}

function normalizeXPTransactions(values) {
  if (!Array.isArray(values)) return [];
  return values.filter(item => item && typeof item.id === "string" &&
    Number.isSafeInteger(Number(item.amount)) && Number(item.amount) !== 0 &&
    ["earned", "spent", "adjustment"].includes(item.type) &&
    typeof item.source === "string"
  ).map(item => ({
    id: item.id,
    date: typeof item.date === "string" ? item.date : "",
    amount: Number(item.amount),
    source: item.source.slice(0, 40),
    description: typeof item.description === "string" ? item.description.slice(0, 200) : "",
    type: item.type,
    relatedId: typeof item.relatedId === "string" ? item.relatedId.slice(0, 100) : ""
  }));
}

function validWalletNumber(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) >= 0;
}

function normalizeWalletMigration(value) {
  if (value !== undefined && (!value || typeof value !== "object" || Array.isArray(value))) {
    throw new Error("Стан перенесення XP має некоректний формат.");
  }
  const migration = value || {};
  const amount = field => {
    if (migration[field] === undefined) return 0;
    if (!validWalletNumber(migration[field])) {
      throw new Error("Сума перенесення XP має некоректний формат.");
    }
    return Number(migration[field]);
  };
  return {
    bodyHistoryCredited: Boolean(migration.bodyHistoryCredited),
    migratedBodyXP: amount("migratedBodyXP"),
    unreconciledBodyXP: amount("unreconciledBodyXP"),
    legacyLedgerInitialized: Boolean(migration.legacyLedgerInitialized)
  };
}

function initializeLegacyXPHistory(target) {
  const migration = target.xpWalletMigration;
  if (migration.legacyLedgerInitialized) return false;
  const purchases = target.purchases.filter(item =>
    item && Number.isSafeInteger(Number(item.price)) && Number(item.price) > 0
  );
  const previousSpent = purchases.reduce((sum, item) => sum + Number(item.price), 0);
  const openingAmount = target.balance + previousSpent;
  if (!Number.isSafeInteger(previousSpent) || !Number.isSafeInteger(openingAmount)) {
    throw new Error("Сума старих покупок завелика для безпечного журналу XP.");
  }
  if (openingAmount > 0) {
    target.xpTransactions.push({
      id: crypto.randomUUID(),
      date: "",
      amount: openingAmount,
      source: "migration",
      description: "Початковий баланс до запуску журналу XP",
      type: "adjustment",
      relatedId: ""
    });
  }
  target.xpTransactions.push(...purchases.map(item => ({
    id: crypto.randomUUID(),
    date: typeof item.date === "string" ? item.date : "",
    amount: -Number(item.price),
    source: "shop",
    description: `Історична покупка: ${item.name || "Винагорода"}`,
    type: "spent",
    relatedId: typeof item.id === "string" ? item.id : ""
  })));
  migration.legacyLedgerInitialized = true;
  return true;
}

function migrateLegacyBodyXP(target) {
  const migration = target.xpWalletMigration;
  if (migration.bodyHistoryCredited) return false;
  const entries = [];
  const seen = new Set();
  for (const entry of target.bodyRpg.xpHistory) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const amount = Number(entry.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0) continue;
    entries.push(entry);
  }
  const bodyXP = entries.reduce((sum, entry) => sum + Number(entry.amount), 0);
  const recordedBodyXP = Math.max(0, Number(target.bodyRpg.xp) || 0);
  if (!Number.isSafeInteger(bodyXP) || !Number.isSafeInteger(target.balance + bodyXP) ||
      !Number.isSafeInteger(target.earned + bodyXP)) {
    throw new Error("Історичний Body XP завеликий для безпечного перенесення.");
  }
  target.balance += bodyXP;
  target.xpTransactions.push(...entries.map(entry => ({
    id: crypto.randomUUID(),
    date: typeof entry.date === "string" ? entry.date : "",
    amount: Number(entry.amount),
    source: "body",
    description: `Перенесено до спільного гаманця: ${entry.label || "Нагорода BODY RPG"}`,
    type: "earned",
    relatedId: entry.id
  })));
  target.xpClaims.push(...entries.map(entry => `body:${entry.id}`));
  migration.bodyHistoryCredited = true;
  migration.migratedBodyXP = bodyXP;
  migration.unreconciledBodyXP = Math.max(0, recordedBodyXP - bodyXP);
  return true;
}

function freshDefaultData() {
  return {
    ...defaultData,
    quests: [],
    done: [],
    daily: {},
    debts: [],
    payments: [],
    purchases: [],
    customShopItems: [],
    incomes: [],
    expenses: [],
    loans: [],
    expenseCategories: [...DEFAULT_CATEGORIES],
    bodyRpg: createDefaultBodyRpg(),
    familyRpg: createDefaultFamilyRpg(),
    habitRpg: createDefaultHabitRpg(),
    xpTransactions: [],
    xpClaims: [],
    xpWalletMigration: {
      bodyHistoryCredited: true,
      migratedBodyXP: 0,
      unreconciledBodyXP: 0,
      legacyLedgerInitialized: true
    }
  };
}

function loadData() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) {
      return freshDefaultData();
    }
    const saved = JSON.parse(stored);
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
      throw new Error("Кореневий формат збережених даних некоректний.");
    }
    const arrayFields = [
      "quests", "done", "debts", "payments", "purchases", "customShopItems",
      "incomes", "expenses", "loans", "expenseCategories", "xpTransactions", "xpClaims"
    ];
    if (arrayFields.some(key => Object.prototype.hasOwnProperty.call(saved, key) && !Array.isArray(saved[key]))) {
      throw new Error("Одне зі списків збережених даних має некоректний формат.");
    }
    for (const [key, collections] of Object.entries({
      bodyRpg: ["measurements", "xpHistory", "awardedTrackingDates", "workoutQuestIds", "unlockedAchievements", "unlockedMilestones"],
      familyRpg: ["tasks", "goals", "xpHistory", "taskClaims", "completionHistory", "unlockedAchievements"],
      habitRpg: ["habits", "completions", "milestoneClaims", "challengeClaims", "challenges"]
    })) {
      const section = saved[key];
      if (section !== undefined && (!section || typeof section !== "object" || Array.isArray(section) ||
          collections.some(field => Object.prototype.hasOwnProperty.call(section, field) && !Array.isArray(section[field])))) {
        throw new Error(`Розділ «${key}» у збереженні має некоректний формат.`);
      }
    }
    if (saved.daily !== undefined && (!saved.daily || typeof saved.daily !== "object" || Array.isArray(saved.daily))) {
      throw new Error("Історія щоденного прогресу має некоректний формат.");
    }

    const merged = { ...defaultData, ...saved };

    ["quests", "done", "debts", "payments", "purchases", "customShopItems",
     "incomes", "expenses", "loans", "expenseCategories"].forEach(key => {
      if (!Array.isArray(merged[key])) merged[key] = [];
    });
    merged.customShopItems = normalizeCustomShopItems(merged.customShopItems);

    if (!merged.daily || typeof merged.daily !== "object") merged.daily = {};
    merged.bodyRpg = normalizeBodyRpg(merged.bodyRpg);
    merged.familyRpg = normalizeFamilyRpg(merged.familyRpg);
    merged.habitRpg = normalizeHabitRpg(merged.habitRpg);
    if (!validWalletNumber(merged.earned) || !validWalletNumber(merged.balance)) {
      throw new Error("Значення XP у збереженні некоректні.");
    }
    merged.earned = Number(merged.earned);
    merged.balance = Number(merged.balance);
    merged.xpTransactions = normalizeXPTransactions(merged.xpTransactions);
    merged.xpClaims = cleanUniqueStrings(merged.xpClaims);
    merged.xpWalletMigration = normalizeWalletMigration(saved.xpWalletMigration);
    if (!validWalletNumber(merged.earned + merged.xpWalletMigration.migratedBodyXP)) {
      throw new Error("Загальний XP завеликий для безпечного обліку.");
    }

    merged.xpClaims.push(...Object.entries(merged.daily).flatMap(([date, day]) => [
      ...(day.checkin ? [`daily:${date}:checkin`] : []),
      ...(day.morning ? [`daily:${date}:morning`] : []),
      ...(day.evening ? [`daily:${date}:evening`] : []),
      ...(Number(day.incomeXP) > 0 ? [`daily-income:${date}`] : [])
    ]));
    merged.xpClaims.push(...merged.done.filter(item => item && typeof item.id === "string")
      .map(item => `quest:${item.id}`));
    merged.xpClaims.push(...merged.bodyRpg.xpHistory.filter(item => typeof item.id === "string")
      .map(item => `body:${item.id}`));
    merged.xpClaims = [...new Set(merged.xpClaims)];
    const legacyHabitsMigrated = migrateLegacyDailyHabits(merged, merged.daily);

    merged.expenseCategories = [
      ...new Set([...DEFAULT_CATEGORIES, ...merged.expenseCategories])
    ];

    // Старі записи зберігаються. Старі погашення не віднімаємо повторно
    // від капіталу, оскільки вони були внесені до появи обліку капіталу.
    if (merged.capitalXPLevel === null || merged.capitalXPLevel === undefined) {
      merged.capitalXPLevel = Math.max(0, Math.floor(calculateCapital(merged) / 5000));
    }

    const ledgerInitialized = initializeLegacyXPHistory(merged);
    const bodyHistoryCredited = migrateLegacyBodyXP(merged);
    const historyMigrated = legacyHabitsMigrated || ledgerInitialized || bodyHistoryCredited;
    if (historyMigrated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch (error) {
    console.error("Помилка завантаження даних:", error);
    storageLoadError = "Не вдалося безпечно прочитати збереження. Імпортуй резервну копію або перевір дані; зміни до відновлення не перезапишуть їх.";
    return freshDefaultData();
  }
}

data = loadData();

function normalizeCustomShopItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter(item =>
    item && typeof item.id === "string" && item.id.trim() &&
    typeof item.name === "string" && item.name.trim() &&
    Number.isSafeInteger(Number(item.price)) && Number(item.price) > 0 && Number(item.price) <= 1000000
  ).slice(0, 100).map(item => ({
    id: item.id,
    name: item.name.trim().slice(0, 60),
    description: typeof item.description === "string" ? item.description.trim().slice(0, 180) : "",
    price: Number(item.price)
  }));
}

function save() {
  if (storageLoadError) {
    showToast("Збереження заблоковано, щоб не перезаписати пошкоджені дані. Імпортуй резервну копію.");
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Помилка збереження даних:", error);
    showToast("Не вдалося зберегти зміни. Перевір вільне місце у сховищі браузера.");
    return false;
  }
  render();
  return true;
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function todayData() {
  const key = todayKey();
  if (!data.daily[key]) {
    data.daily[key] = {
      income: 0,
      incomeXP: 0,
      checkin: false,
      morning: false,
      evening: false
    };
  }
  return data.daily[key];
}

function money(value) {
  return new Intl.NumberFormat("uk-UA", {
    maximumFractionDigits: 2
  }).format(Number(value) || 0) + " ₴";
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function lifetimeXP() {
  return data.earned + data.xpWalletMigration.migratedBodyXP;
}

function recordXPTransaction(type, amount, source, description, relatedId = "", date = new Date().toISOString()) {
  if (!Number.isSafeInteger(amount) || amount === 0) return false;
  data.xpTransactions.push({
    id: crypto.randomUUID(),
    date,
    amount,
    source,
    description: String(description || "Операція з XP").slice(0, 200),
    type,
    relatedId: String(relatedId || "").slice(0, 100)
  });
  return true;
}

function addXP(amount, source = "general", description = "Нагорода", options = {}) {
  amount = Number(amount);
  if (!Number.isSafeInteger(amount) || amount <= 0 ||
      !Number.isSafeInteger(data.earned + amount) || !Number.isSafeInteger(data.balance + amount)) return false;
  const dedupeKey = typeof options.dedupeKey === "string" ? options.dedupeKey : "";
  if (dedupeKey && data.xpClaims.includes(dedupeKey)) return false;
  if (dedupeKey) data.xpClaims.push(dedupeKey);
  data.earned += amount;
  data.balance += amount;
  recordXPTransaction("earned", amount, source, description, options.relatedId, options.date);
  return true;
}

function adjustXPBalance(amount, description, relatedId = "") {
  amount = Number(amount);
  if (!Number.isSafeInteger(amount) || amount === 0) return false;
  if (amount < 0) {
    const removed = Math.min(data.balance, Math.abs(amount));
    if (!removed) return false;
    data.balance -= removed;
    recordXPTransaction("adjustment", -removed, "correction", description, relatedId);
    return true;
  }
  if (!Number.isSafeInteger(data.balance + amount)) return false;
  data.balance += amount;
  recordXPTransaction("adjustment", amount, "correction", description, relatedId);
  return true;
}

function removeXP(amount, description = "Скасування попередньої винагороди", relatedId = "") {
  return adjustXPBalance(-Math.abs(Number(amount) || 0), description, relatedId);
}

function spendXP(amount, description = "Покупка винагороди", relatedId = "") {
  amount = Number(amount);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    showToast("Ціна винагороди має бути додатним цілим числом XP.");
    return false;
  }
  if (data.balance < amount) {
    showToast("Недостатньо XP!");
    return false;
  }
  data.balance -= amount;
  recordXPTransaction("spent", -amount, "shop", description, relatedId);
  return true;
}

function levelInfo() {
  const level = Math.floor(data.earned / 100) + 1;
  const current = data.earned % 100;
  return { level, current, percent: current };
}

function calculateCapital(source = data) {
  const dailyIncome = Object.values(source.daily || {})
    .reduce((sum, day) => sum + (Number(day.income) || 0), 0);

  const extraIncome = (source.incomes || [])
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const loanIncome = (source.loans || [])
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const expenses = (source.expenses || [])
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const repayments = (source.payments || [])
    .filter(item => item.affectsCapital === true)
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return dailyIncome + extraIncome + loanIncome - expenses - repayments;
}

function capitalBreakdown() {
  const dailyIncome = Object.values(data.daily)
    .reduce((sum, day) => sum + (Number(day.income) || 0), 0);
  const extraIncome = data.incomes.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const loanIncome = data.loans.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const expenses = data.expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const repayments = data.payments
    .filter(item => item.affectsCapital === true)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return { dailyIncome, extraIncome, loanIncome, expenses, repayments };
}

function awardCapitalXP() {
  const currentThreshold = Math.max(0, Math.floor(calculateCapital() / 5000));
  const alreadyAwarded = Number(data.capitalXPLevel) || 0;

  if (currentThreshold > alreadyAwarded) {
    const reward = (currentThreshold - alreadyAwarded) * 50;
    data.capitalXPLevel = currentThreshold;
    addXP(reward, "finance", `Нагорода за рівень капіталу ${currentThreshold}`, {
      dedupeKey: `capital-level:${currentThreshold}`,
      relatedId: String(currentThreshold)
    });
    showToast(`💎 Новий рівень капіталу! +${reward} XP`);
  }
}

function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2500);
}

function openTab(tabName) {
  document.querySelectorAll(".page").forEach(page => page.classList.add("hidden"));
  document.querySelectorAll(".tab").forEach(tab => {
    tab.classList.remove("active");
    tab.removeAttribute("aria-current");
  });

  const page = document.getElementById(tabName);
  const button = document.querySelector(`.tab[data-tab="${tabName}"]`);

  if (page) page.classList.remove("hidden");
  if (button) {
    button.classList.add("active");
    button.setAttribute("aria-current", "page");
  }

  if (tabName === "finance") renderFinance();
  if (tabName === "statistics") renderStatistics();
  if (tabName === "habits") renderHabitCoach();
  if (tabName === "body") renderBodyRpg();
  if (tabName === "family") renderFamilyRpg();
  if (button) button.scrollIntoView({ block: "nearest", inline: "nearest" });
}

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => openTab(button.dataset.tab));
});

document.querySelectorAll("[data-open-tab]").forEach(button => {
  button.addEventListener("click", () => {
    openTab(button.dataset.openTab);
    const field = document.getElementById(button.dataset.focus);
    if (field) setTimeout(() => field.focus(), 0);
  });
});

// ---------- ДОХІД ЗА ДЕНЬ ----------

function incomeXPFor(amount) {
  const target = Number(data.target) || 6000;
  if (amount >= target) return 20;
  if (amount >= target * 0.75) return 15;
  if (amount >= target * 0.5) return 10;
  if (amount >= target * 0.25) return 5;
  return 0;
}

function updateIncomePreview() {
  const amount = Number(document.getElementById("income").value) || 0;
  const xp = incomeXPFor(amount);
  document.getElementById("incomePreview").textContent =
    amount > 0 ? `За цей дохід: +${xp} XP` : "Введи суму для розрахунку XP";
}

document.getElementById("income").addEventListener("input", updateIncomePreview);

document.getElementById("saveIncome").addEventListener("click", () => {
  const amount = Number(document.getElementById("income").value);

  if (!Number.isFinite(amount) || amount < 0) {
    showToast("Введи коректну суму");
    return;
  }

  const day = todayData();
  const newXP = incomeXPFor(amount);

  if (newXP > 0) addXP(newXP, "income", "Щоденна винагорода за дохід", {
    dedupeKey: `daily-income:${todayKey()}`,
    relatedId: todayKey()
  });

  day.income = amount;
  day.incomeXP = newXP;

  awardCapitalXP();
  save();
  showToast("Денний дохід збережено!");
});

// ---------- КВЕСТИ ----------

const questRewards = {
  easy: 10,
  medium: 25,
  hard: 50,
  epic: 100
};

document.getElementById("addQuest").addEventListener("click", () => {
  const name = document.getElementById("questName").value.trim();
  const category = document.getElementById("questCategory").value;
  const difficulty = document.getElementById("questDifficulty").value;

  if (!name) {
    showToast("Введи назву квесту");
    return;
  }

  data.quests.push({
    id: crypto.randomUUID(),
    name,
    category,
    difficulty,
    xp: questRewards[difficulty] || 10,
    bodyActivity: document.getElementById("questBodyActivity").checked,
    created: new Date().toISOString()
  });

  document.getElementById("questName").value = "";
  document.getElementById("questBodyActivity").checked = false;
  save();
  showToast("Квест створено!");
});

function completeQuest(id) {
  const index = data.quests.findIndex(q => q.id === id);
  if (index === -1) return;

  const quest = data.quests.splice(index, 1)[0];
  quest.completedAt = new Date().toISOString();
  data.done.push(quest);

  addXP(quest.xp, "quest", `Виконано квест: ${quest.name}`, {
    dedupeKey: `quest:${quest.id}`,
    relatedId: quest.id
  });
  if (quest.bodyActivity && !data.bodyRpg.workoutQuestIds.includes(quest.id)) {
    data.bodyRpg.workoutQuestIds.push(quest.id);
    awardBodyXP(`workout:${quest.id}`, 20, "Тренування завершено");
    evaluateBodyAchievements();
  }
  save();
  showToast(`Квест виконано! +${quest.xp} XP`);
}

function deleteQuest(id) {
  const quest = data.quests.find(item => item.id === id);
  if (!quest || !confirm(`Видалити завдання «${quest.name}»?`)) return;
  data.quests = data.quests.filter(q => q.id !== id);
  save();
}

function questHTML(quest, completed = false) {
  const difficultyNames = {
    easy: "Легкий",
    medium: "Середній",
    hard: "Складний",
    epic: "Епічний"
  };
  const difficulty = difficultyNames[quest.difficulty] || (quest.difficulty ? "Інша складність" : "");

  return `
    <div class="item">
      <div>
        <div class="item-name">${escapeHTML(quest.name)}</div>
        <div class="item-meta">${escapeHTML(quest.category || "Особисте")}${difficulty ? ` · ${difficulty}` : ""}${quest.bodyActivity ? " · Фізична активність" : ""}</div>
      </div>
      <div class="item-actions">
        <span class="xp">+${Number(quest.xp) || 0} XP</span>
        ${completed
          ? `<button class="remove" onclick="deleteDoneQuest('${quest.id}')">Видалити</button>`
          : `<button class="complete" onclick="completeQuest('${quest.id}')">Виконати</button>
             <button class="remove" onclick="deleteQuest('${quest.id}')">✕</button>`}
      </div>
    </div>`;
}

function deleteDoneQuest(id) {
  const quest = data.done.find(item => item.id === id);
  if (!quest || !confirm(`Видалити виконане завдання «${quest.name}» з історії?`)) return;
  data.done = data.done.filter(q => q.id !== id);
  save();
}

function openTransactionEditor(type, id) {
  const record = type === "dailyIncome"
    ? data.daily[id]
    : (type === "income" ? data.incomes : data.expenses).find(item => item.id === id);
  if (!record) return;

  const dialog = document.getElementById("transactionEditor");
  document.getElementById("editTransactionType").value = type;
  document.getElementById("editTransactionId").value = id;
  const amount = type === "dailyIncome" ? record.income : record.amount;
  document.getElementById("editTransactionAmount").value = amount ?? "";

  const incomeFields = document.getElementById("editIncomeFields");
  const expenseFields = document.getElementById("editExpenseFields");
  incomeFields.classList.toggle("hidden", type !== "income" && type !== "dailyIncome");
  expenseFields.classList.toggle("hidden", type !== "expense");

  if (type === "income") {
    document.getElementById("editIncomeName").value = record.name || "";
    document.getElementById("transactionEditorTitle").textContent = "Редагувати дохід";
    document.getElementById("editIncomeName").closest(".field").classList.remove("hidden");
  } else if (type === "dailyIncome") {
    document.getElementById("transactionEditorTitle").textContent = "Редагувати денний дохід";
    document.getElementById("editIncomeName").closest(".field").classList.add("hidden");
  } else {
    const categorySelect = document.getElementById("editExpenseCategory");
    categorySelect.innerHTML = data.expenseCategories.map(category =>
      `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
    ).join("");
    categorySelect.value = data.expenseCategories.includes(record.category)
      ? record.category
      : data.expenseCategories[0];
    document.getElementById("editExpenseDescription").value = record.description || "";
    document.getElementById("transactionEditorTitle").textContent = "Редагувати витрату";
  }

  dialog.showModal();
  document.getElementById("editTransactionAmount").focus();
}

function closeTransactionEditor() {
  document.getElementById("transactionEditor").close();
}

document.getElementById("closeTransactionEditor").addEventListener("click", closeTransactionEditor);
document.getElementById("cancelTransactionEdit").addEventListener("click", closeTransactionEditor);

document.getElementById("saveTransactionEdit").addEventListener("click", () => {
  const type = document.getElementById("editTransactionType").value;
  const id = document.getElementById("editTransactionId").value;
  const amount = Number(document.getElementById("editTransactionAmount").value);
  const record = type === "dailyIncome"
    ? data.daily[id]
    : (type === "income" ? data.incomes : data.expenses).find(item => item.id === id);

  if (!record || !Number.isFinite(amount) || (type === "dailyIncome" ? amount < 0 : amount <= 0)) {
    showToast("Вкажи коректну суму");
    return;
  }

  if (type === "dailyIncome") {
    const newXP = incomeXPFor(amount);
    if (newXP > 0) addXP(newXP, "income", "Щоденна винагорода за дохід", {
      dedupeKey: `daily-income:${id}`,
      relatedId: id
    });
    record.income = amount;
    record.incomeXP = newXP;
  } else if (type === "income") {
    const name = document.getElementById("editIncomeName").value.trim();
    if (!name) {
      showToast("Вкажи джерело доходу");
      return;
    }
    record.amount = amount;
    record.name = name;
  } else {
    record.amount = amount;
    record.category = document.getElementById("editExpenseCategory").value;
    const description = document.getElementById("editExpenseDescription").value.trim();
    record.description = description || record.category;
  }

  awardCapitalXP();
  closeTransactionEditor();
  save();
  showToast(type === "expense" ? "Витрату оновлено!" : "Дохід оновлено!");
});

// ---------- МАГАЗИН ----------

const shopItems = [
  { id: "coffee", name: "☕ Кава / смаколик", description: "Невелика винагорода собі", price: 100 },
  { id: "movie", name: "🎬 Вечір кіно", description: "Час для відпочинку", price: 250 },
  { id: "game", name: "🎮 Ігровий вечір", description: "Час на улюблену гру", price: 400 },
  { id: "outing", name: "🌆 Вихідний для себе", description: "Приємна активність", price: 700 },
  { id: "big", name: "🎁 Велика винагорода", description: "Особливий подарунок", price: 1500 }
];
let shopPurchasePending = false;

function allShopItems() {
  return [...shopItems, ...data.customShopItems];
}

function buyItem(id) {
  if (shopPurchasePending) return;
  const item = allShopItems().find(product => product.id === id);
  if (!item) return;

  shopPurchasePending = true;
  const confirmed = confirm(`Придбати «${item.name}» за ${item.price} XP?`);
  if (!confirmed) {
    shopPurchasePending = false;
    return;
  }
  const purchaseId = crypto.randomUUID();
  if (!spendXP(item.price, `Купівля винагороди: ${item.name}`, purchaseId)) {
    shopPurchasePending = false;
    return;
  }

  data.purchases.push({
    id: purchaseId,
    name: item.name,
    price: item.price,
    date: new Date().toISOString()
  });

  if (!save()) {
    data.balance += item.price;
    data.purchases = data.purchases.filter(purchase => purchase.id !== purchaseId);
    data.xpTransactions = data.xpTransactions.filter(item => item.relatedId !== purchaseId);
    shopPurchasePending = false;
    return;
  }
  shopPurchasePending = false;
  showToast("Покупку додано!");
}

document.getElementById("customShopItemForm").addEventListener("submit", event => {
  event.preventDefault();
  const nameInput = document.getElementById("customShopItemName");
  const descriptionInput = document.getElementById("customShopItemDescription");
  const priceInput = document.getElementById("customShopItemPrice");
  const name = nameInput.value.trim();
  const price = Number(priceInput.value);

  if (!name || name.length > 60 || !Number.isSafeInteger(price) || price <= 0 || price > 1000000) {
    showToast("Вкажи назву та ціну XP цілим додатним числом");
    return;
  }
  if (data.customShopItems.length >= 100) {
    showToast("У крамниці вже є максимальна кількість власних винагород");
    return;
  }

  data.customShopItems.push({
    id: crypto.randomUUID(),
    name,
    description: descriptionInput.value.trim().slice(0, 180),
    price
  });
  event.currentTarget.reset();
  save();
  showToast("Винагороду додано до крамниці!");
});

document.getElementById("shopList").addEventListener("click", event => {
  const button = event.target.closest("button[data-shop-action]");
  if (!button) return;
  const item = allShopItems().find(product => product.id === button.dataset.itemId);
  if (!item) return;

  if (button.dataset.shopAction === "buy") {
    buyItem(item.id);
  } else if (button.dataset.shopAction === "delete") {
    if (!data.customShopItems.some(product => product.id === item.id)) return;
    if (!confirm(`Видалити «${item.name}» з крамниці?`)) return;
    data.customShopItems = data.customShopItems.filter(product => product.id !== item.id);
    save();
    showToast("Винагороду видалено з крамниці");
  }
});

// ---------- ФІНАНСИ: ДОХОДИ ----------

document.getElementById("addFinanceIncome").addEventListener("click", () => {
  const amount = Number(document.getElementById("financeIncomeAmount").value);
  const name = document.getElementById("financeIncomeName").value.trim();

  if (!Number.isFinite(amount) || amount <= 0 || !name) {
    showToast("Вкажи джерело та коректну суму");
    return;
  }

  data.incomes.push({
    id: crypto.randomUUID(),
    amount,
    name,
    date: new Date().toISOString()
  });

  document.getElementById("financeIncomeAmount").value = "";
  document.getElementById("financeIncomeName").value = "";

  awardCapitalXP();
  save();
  showToast("Дохід додано!");
});

// ---------- ФІНАНСИ: ВИТРАТИ ----------

function refreshCategorySelect() {
  const select = document.getElementById("expenseCategory");
  const selected = select.value;

  select.innerHTML = data.expenseCategories.map(category =>
    `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
  ).join("");

  if (data.expenseCategories.includes(selected)) select.value = selected;
}

document.getElementById("addExpense").addEventListener("click", () => {
  const amount = Number(document.getElementById("expenseAmount").value);
  const category = document.getElementById("expenseCategory").value;
  const description = document.getElementById("expenseDescription").value.trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Вкажи коректну суму витрати");
    return;
  }

  data.expenses.push({
    id: crypto.randomUUID(),
    amount,
    category,
    description: description || category,
    date: new Date().toISOString()
  });

  document.getElementById("expenseAmount").value = "";
  document.getElementById("expenseDescription").value = "";

  awardCapitalXP();
  save();

  if (calculateCapital() < 0) {
    const borrowed = confirm(
      `Твій капітал став від'ємним (${money(calculateCapital())}). Ти позичив гроші, щоб покрити витрати?`
    );

    if (borrowed) {
      const source = prompt("У кого або де ти позичив гроші?");
      if (source && source.trim()) {
        const amountText = prompt("Яку суму позичив у гривнях?");
        const loanAmount = Number(amountText);

        if (Number.isFinite(loanAmount) && loanAmount > 0) {
          recordLoan(source.trim(), loanAmount);
        } else {
          showToast("Позику не записано: сума некоректна");
        }
      }
    }
  }
});

// ---------- ФІНАНСИ: ПОЗИКИ ----------

function recordLoan(source, amount) {
  const loan = {
    id: crypto.randomUUID(),
    source,
    amount,
    date: new Date().toISOString()
  };

  data.loans.push(loan);

  data.debts.push({
    id: crypto.randomUUID(),
    name: source,
    type: "Позика",
    amount,
    originalAmount: amount,
    monthly: 0,
    source: "loan",
    loanId: loan.id,
    created: new Date().toISOString()
  });

  awardCapitalXP();
  save();
  showToast("Позика записана, борг створено!");
}

document.getElementById("addLoan").addEventListener("click", () => {
  const source = document.getElementById("loanSource").value.trim();
  const amount = Number(document.getElementById("loanAmount").value);

  if (!source || !Number.isFinite(amount) || amount <= 0) {
    showToast("Вкажи джерело та суму позики");
    return;
  }

  recordLoan(source, amount);

  document.getElementById("loanSource").value = "";
  document.getElementById("loanAmount").value = "";
});

// ---------- КАТЕГОРІЇ ВИТРАТ ----------

function addCustomCategory() {
  const category = prompt("Назва нової категорії витрат:");
  if (!category || !category.trim()) return;

  const clean = category.trim();

  if (data.expenseCategories.includes(clean)) {
    showToast("Така категорія вже існує");
    return;
  }

  data.expenseCategories.push(clean);
  save();
  showToast("Категорію додано!");
}

document.getElementById("addCategory").addEventListener("click", addCustomCategory);

// ---------- БОРГИ ----------

document.getElementById("addDebt").addEventListener("click", () => {
  const name = document.getElementById("debtName").value.trim();
  const type = document.getElementById("debtType").value;
  const amount = Number(document.getElementById("debtAmount").value);
  const monthly = Number(document.getElementById("debtMonthly").value) || 0;

  if (!name || !Number.isFinite(amount) || amount <= 0) {
    showToast("Вкажи кредитора та суму боргу");
    return;
  }

  data.debts.push({
    id: crypto.randomUUID(),
    name,
    type,
    amount,
    originalAmount: amount,
    monthly,
    created: new Date().toISOString()
  });

  document.getElementById("debtName").value = "";
  document.getElementById("debtAmount").value = "";
  document.getElementById("debtMonthly").value = "";

  save();
  showToast("Борг додано!");
});

function makePayment(id) {
  const debt = data.debts.find(item => item.id === id);
  if (!debt) return;

  const amountText = prompt(
    `Борг: ${debt.name}\nЗалишок: ${money(debt.amount)}\n\nСкільки сплатив?`
  );
  if (amountText === null) return;

  const amount = Number(amountText);

  if (!Number.isFinite(amount) || amount <= 0 || amount > debt.amount) {
    showToast("Перевір суму платежу");
    return;
  }

  debt.amount = Math.max(0, debt.amount - amount);

  data.payments.push({
    id: crypto.randomUUID(),
    debtId: debt.id,
    debtName: debt.name,
    amount,
    date: new Date().toISOString(),
    affectsCapital: true
  });

  awardCapitalXP();
  save();
  showToast("Платіж записано!");
}

function deleteDebt(id) {
  const debt = data.debts.find(item => item.id === id);
  if (!debt) return;

  if (!confirm(`Видалити борг «${debt.name}» зі списку?`)) return;

  // Видалення боргу не скасовує отриману раніше позику
  // і не змінює історію руху грошей.
  data.debts = data.debts.filter(item => item.id !== id);
  save();
}

function deleteExpense(id) {
  if (!confirm("Видалити цю витрату з історії?")) return;
  data.expenses = data.expenses.filter(item => item.id !== id);
  save();
}

function deleteIncome(id) {
  if (!confirm("Видалити цей дохід з історії?")) return;
  data.incomes = data.incomes.filter(item => item.id !== id);
  save();
}

// ---------- СТАТИСТИКА ----------

function inSelectedPeriod(dateString, period) {
  const date = new Date(dateString);
  const now = new Date();

  if (period === "all") return true;

  if (period === "year") {
    return date.getFullYear() === now.getFullYear();
  }

  return date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth();
}

function renderExpenseStats() {
  const period = document.getElementById("expensePeriod").value;
  const expenses = data.expenses.filter(item => inSelectedPeriod(item.date, period));

  const totals = {};
  let grandTotal = 0;

  expenses.forEach(item => {
    const category = item.category || "📦 Інше";
    const amount = Number(item.amount) || 0;
    totals[category] = (totals[category] || 0) + amount;
    grandTotal += amount;
  });

  const container = document.getElementById("expenseStats");

  if (!expenses.length) {
    container.innerHTML = `<div class="empty">За цей період витрат ще немає.</div>`;
    return;
  }

  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);

  container.innerHTML = `
    <div class="total">Усього витрат: ${money(grandTotal)}</div>
    ${sorted.map(([category, amount]) => {
      const percent = grandTotal ? amount / grandTotal * 100 : 0;
      return `
        <div class="stat-row">
          <span>${escapeHTML(category)}</span>
          <strong>${money(amount)} · ${percent.toFixed(1)}%</strong>
        </div>
        <div class="stat-track"><div class="stat-fill" style="width:${percent}%"></div></div>
      `;
    }).join("")}
  `;
}

// ---------- АНАЛІТИКА ----------

const chartColors = ["#4e8d68", "#6f8fb8", "#d28a57", "#a17bb2", "#54a3a0", "#ce7180", "#9d9a57"];

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateKeyFor(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : localDateKey(date);
}

function dateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function shiftDate(date, days) {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

function calendarDayCount(start, end) {
  const startUTC = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endUTC = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.max(1, Math.floor((endUTC - startUTC) / 86400000) + 1);
}

function dateInRange(key, range) {
  return Boolean(key) && key >= localDateKey(range.start) && key <= localDateKey(range.end);
}

function collectFinancialRecords() {
  const records = [];

  Object.entries(data.daily || {}).forEach(([date, day]) => {
    const amount = Number(day && day.income) || 0;
    if (amount > 0) records.push({ kind: "income", amount, dateKey: dateKeyFor(date), dailyGoal: true });
  });

  (data.incomes || []).forEach(item => {
    records.push({ kind: "income", amount: Number(item.amount) || 0, dateKey: dateKeyFor(item.date), item });
  });
  (data.expenses || []).forEach(item => {
    records.push({ kind: "expense", amount: Number(item.amount) || 0, dateKey: dateKeyFor(item.date), item });
  });
  (data.loans || []).forEach(item => {
    records.push({ kind: "loan", amount: Number(item.amount) || 0, dateKey: dateKeyFor(item.date), item });
  });
  (data.payments || []).forEach(item => {
    records.push({
      kind: "repayment",
      amount: Number(item.amount) || 0,
      dateKey: dateKeyFor(item.date),
      capitalAffecting: item.affectsCapital === true,
      item
    });
  });

  return records.filter(item => item.dateKey && Number.isFinite(item.amount) && item.amount > 0);
}

function getStatisticsRange() {
  const period = document.getElementById("statisticsPeriod").value;
  const today = dateFromKey(todayKey());
  let start;
  let end = today;

  if (period === "custom") {
    const from = document.getElementById("statisticsFrom").value;
    const to = document.getElementById("statisticsTo").value;
    if (!from || !to) return null;
    start = dateFromKey(from);
    end = dateFromKey(to);
    if (start > end || start > today) return null;
    if (end > today) end = today;
    return { period, start, end };
  }

  if (period === "day") {
    start = today;
  } else if (period === "week") {
    const mondayOffset = (today.getDay() + 6) % 7;
    start = shiftDate(today, -mondayOffset);
  } else if (period === "month") {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (period === "year") {
    start = new Date(today.getFullYear(), 0, 1);
  } else {
    const dates = collectFinancialRecords().map(record => record.dateKey)
      .concat(Object.keys(data.daily || {}).map(dateKeyFor))
      .filter(Boolean)
      .sort();
    start = dates.length ? dateFromKey(dates[0]) : today;
    end = dates.length && dates[dates.length - 1] > todayKey()
      ? dateFromKey(dates[dates.length - 1])
      : today;
  }

  return { period, start, end };
}

function makeBuckets(range) {
  const dayCount = calendarDayCount(range.start, range.end);
  const unit = dayCount <= 45 ? "day" : dayCount <= 730 ? "month" : "quarter";
  const buckets = [];

  if (unit === "day") {
    for (let date = new Date(range.start); date <= range.end; date = shiftDate(date, 1)) {
      const key = localDateKey(date);
      buckets.push({ key, start: date, label: date.toLocaleDateString("uk-UA", { day: "numeric", month: "short" }) });
    }
    return buckets;
  }

  let cursor;
  if (unit === "month") {
    cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1);
  } else {
    cursor = new Date(range.start.getFullYear(), Math.floor(range.start.getMonth() / 3) * 3, 1);
  }

  while (cursor <= range.end) {
    const key = unit === "month"
      ? `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`
      : `${cursor.getFullYear()}-Q${Math.floor(cursor.getMonth() / 3) + 1}`;
    buckets.push({
      key,
      start: new Date(cursor),
      label: unit === "month"
        ? cursor.toLocaleDateString("uk-UA", { month: "short", year: "2-digit" })
        : `К${Math.floor(cursor.getMonth() / 3) + 1} ${cursor.getFullYear()}`
    });
    cursor = unit === "month"
      ? new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
      : new Date(cursor.getFullYear(), cursor.getMonth() + 3, 1);
  }

  return buckets;
}

function bucketKeyFor(dateKey, unit) {
  if (unit === "day") return dateKey;
  const [year, month] = dateKey.split("-").map(Number);
  if (unit === "month") return `${year}-${String(month).padStart(2, "0")}`;
  return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
}

function formatAxisValue(value) {
  const amount = Math.abs(Number(value) || 0);
  if (amount >= 1000000) return `${(value / 1000000).toFixed(1)}м`;
  if (amount >= 10000) return `${Math.round(value / 1000)}т`;
  if (amount >= 1000) return `${(value / 1000).toFixed(1)}т`;
  return `${Math.round(value)}`;
}

function chartEmpty(container, message = "За цей період збережених записів немає.") {
  container.innerHTML = `<div class="chart-empty">${escapeHTML(message)}</div>`;
}

function chartSvg(content, label, height = 190) {
  return `<svg viewBox="0 0 360 ${height}" role="img" aria-label="${escapeHTML(label)}" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
}

function installChartTooltips(container) {
  const showTooltip = event => {
    const point = event.target.closest("[data-tip]");
    if (!point) return;
    let tooltip = container.querySelector(".chart-touch-tooltip");
    if (!tooltip) {
      tooltip = document.createElement("div");
      tooltip.className = "chart-touch-tooltip";
      tooltip.setAttribute("role", "status");
      tooltip.setAttribute("aria-live", "polite");
      container.appendChild(tooltip);
    }
    tooltip.textContent = point.dataset.tip;
  };
  container.onclick = showTooltip;
  container.onkeydown = event => {
    if (event.key === "Enter" || event.key === " ") showTooltip(event);
  };
}

function chartAxis(min, max, plot, height = 190) {
  const labels = [];
  for (let index = 0; index <= 2; index++) {
    const value = max - (max - min) * index / 2;
    const y = plot.top + plot.height * index / 2;
    labels.push(`<line class="chart-grid-line" x1="${plot.left}" y1="${y}" x2="${plot.left + plot.width}" y2="${y}"/>`);
    labels.push(`<text class="chart-axis-label" x="${plot.left - 7}" y="${y + 3}" text-anchor="end">${formatAxisValue(value)}</text>`);
  }
  return labels.join("");
}

function renderGroupedBarChart(
  container,
  buckets,
  hasData,
  seriesNames = ["Доходи", "Витрати"],
  chartLabel = "Порівняння доходів і витрат за період"
) {
  if (!hasData || !buckets.length) return chartEmpty(container);

  const width = 360;
  const height = 190;
  const plot = { left: 39, top: 16, width: 309, height: 132 };
  const maxValue = Math.max(1, ...buckets.flatMap(item => [item.income, item.expenses]));
  const slot = plot.width / buckets.length;
  const barWidth = Math.max(2, Math.min(15, (slot - 5) / 2));
  const series = [
    { key: "income", title: seriesNames[0], className: "chart-series-income", side: -1 },
    { key: "expenses", title: seriesNames[1], className: "chart-series-expense", side: 1 }
  ].filter(item => item.title);
  const shapes = [chartAxis(0, maxValue, plot, height)];

  buckets.forEach((item, index) => {
    const center = plot.left + slot * (index + .5);
    series.forEach(({ key, title, className, side }) => {
        const value = item[key] || 0;
        const barHeight = value / maxValue * plot.height;
        const x = center + (series.length === 1 ? 0 : side * (barWidth / 2));
        const y = plot.top + plot.height - barHeight;
        const hint = `${item.label} · ${title.toLowerCase()}: ${money(value)}`;
        shapes.push(`<rect class="${className}" x="${x}" y="${y}" width="${barWidth}" height="${Math.max(value ? 1 : 0, barHeight)}" rx="3" tabindex="0" role="img" aria-label="${escapeHTML(hint)}" data-tip="${escapeHTML(hint)}"><title>${escapeHTML(hint)}</title></rect>`);
    });
    if (index % Math.max(1, Math.ceil(buckets.length / 7)) === 0 || index === buckets.length - 1) {
      shapes.push(`<text class="chart-axis-label" x="${center}" y="${height - 13}" text-anchor="middle">${escapeHTML(item.label)}</text>`);
    }
  });

  const legend = series.map(item =>
    `<span><i class="legend-dot" style="--dot-color:${item.key === "income" ? "#5c9875" : "#d17a78"}"></i>${escapeHTML(item.title)}</span>`
  ).join("");
  container.innerHTML = chartSvg(shapes.join(""), chartLabel) +
    `<div class="chart-legend">${legend}</div>`;
  installChartTooltips(container);
}

function renderLineChart(container, points, options = {}) {
  const usable = points.filter(point => Number.isFinite(point.value));
  if (!options.hasData || !usable.length) return chartEmpty(container, options.emptyMessage);

  const width = 360;
  const height = 190;
  const plot = { left: 40, top: 16, width: 308, height: 132 };
  const values = usable.map(point => point.value);
  if (Number.isFinite(options.goal)) values.push(options.goal);
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (min === max) { min -= 1; max += 1; }
  const padding = (max - min) * .12;
  min -= padding;
  max += padding;
  const x = index => plot.left + (points.length <= 1 ? plot.width / 2 : index * plot.width / (points.length - 1));
  const y = value => plot.top + (max - value) / (max - min) * plot.height;
  const parts = [chartAxis(min, max, plot, height)];
  const zeroY = y(0);
  if (zeroY >= plot.top && zeroY <= plot.top + plot.height) {
    parts.push(`<line class="chart-grid-line" x1="${plot.left}" y1="${zeroY}" x2="${plot.left + plot.width}" y2="${zeroY}" stroke-dasharray="3 4"/>`);
  }

  if (Number.isFinite(options.goal)) {
    const goalY = y(options.goal);
    parts.push(`<line class="chart-series-goal" x1="${plot.left}" y1="${goalY}" x2="${plot.left + plot.width}" y2="${goalY}" stroke-width="1.5"/>`);
  }

  let segment = [];
  const flushSegment = () => {
    if (segment.length > 1) parts.push(`<polyline points="${segment.map(point => `${point.x},${point.y}`).join(" ")}" fill="none" stroke="${options.color || "#39805b"}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
    segment = [];
  };

  points.forEach((point, index) => {
    if (!Number.isFinite(point.value)) { flushSegment(); return; }
    const px = x(index);
    const py = y(point.value);
    segment.push({ x: px, y: py });
    const hint = `${point.label}: ${money(point.value)}`;
    parts.push(`<circle class="chart-point" cx="${px}" cy="${py}" r="4" fill="${options.color || "#39805b"}" tabindex="0" role="img" aria-label="${escapeHTML(hint)}" data-tip="${escapeHTML(hint)}"><title>${escapeHTML(hint)}</title></circle>`);
  });
  flushSegment();

  points.forEach((point, index) => {
    if (index % Math.max(1, Math.ceil(points.length / 7)) === 0 || index === points.length - 1) {
      parts.push(`<text class="chart-axis-label" x="${x(index)}" y="${height - 13}" text-anchor="middle">${escapeHTML(point.label)}</text>`);
    }
  });

  container.innerHTML = chartSvg(parts.join(""), options.label || "Графік за вибраний період") +
    (Number.isFinite(options.goal)
      ? `<div class="chart-legend"><span><i class="legend-dot" style="--dot-color:${options.color || "#39805b"}"></i>Дохід за день</span><span><i class="legend-dot" style="--dot-color:#d0a354"></i>Ціль ${money(options.goal)}</span></div>`
      : "");
  installChartTooltips(container);
}

function renderExpenseDonut(container, expenses) {
  const totals = new Map();
  expenses.forEach(item => {
    const category = item.item.category || "📦 Інше";
    totals.set(category, (totals.get(category) || 0) + item.amount);
  });
  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return chartEmpty(container);

  const visible = sorted.slice(0, 6);
  if (sorted.length > 6) {
    visible.push(["Інші категорії", sorted.slice(6).reduce((sum, item) => sum + item[1], 0)]);
  }
  const total = visible.reduce((sum, item) => sum + item[1], 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const circles = visible.map(([category, amount], index) => {
    const length = amount / total * circumference;
    const color = chartColors[index % chartColors.length];
    const hint = `${category}: ${money(amount)} (${(amount / total * 100).toFixed(1)}%)`;
    const circle = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${color}" stroke-width="23" stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)" tabindex="0" role="img" aria-label="${escapeHTML(hint)}" data-tip="${escapeHTML(hint)}"><title>${escapeHTML(hint)}</title></circle>`;
    offset += length;
    return circle;
  }).join("");
  const legend = visible.map(([category, amount], index) =>
    `<div class="donut-legend-item"><i class="legend-dot" style="--dot-color:${chartColors[index % chartColors.length]}"></i><span>${escapeHTML(category)}</span><strong>${(amount / total * 100).toFixed(0)}%</strong></div>`
  ).join("");

  container.innerHTML = `<div class="donut-wrap"><svg class="donut-svg" viewBox="0 0 160 160" role="img" aria-label="Витрати за категоріями">${circles}<text x="80" y="77" text-anchor="middle" fill="#19251f" font-size="12" font-weight="700">${escapeHTML(money(total))}</text><text x="80" y="94" text-anchor="middle" fill="#78847e" font-size="9">витрати</text></svg><div class="donut-legend">${legend}</div></div>`;
  installChartTooltips(container);
}

function formatRangeLabel(range) {
  const format = date => date.toLocaleDateString("uk-UA", { day: "numeric", month: "long", year: "numeric" });
  if (localDateKey(range.start) === localDateKey(range.end)) return format(range.start);
  return `${format(range.start)} — ${format(range.end)}`;
}

function renderStatistics() {
  const period = document.getElementById("statisticsPeriod").value;
  const customRange = document.getElementById("customDateRange");
  customRange.classList.toggle("hidden", period !== "custom");
  const range = getStatisticsRange();
  const overview = document.getElementById("statisticsOverview");
  const insights = document.getElementById("statisticsInsights");
  const emptyNotice = document.getElementById("statisticsEmptyNotice");

  if (!range) {
    emptyNotice.classList.add("hidden");
    document.getElementById("statisticsPeriodLabel").textContent = "Обери початкову й кінцеву дату, щоб переглянути період.";
    overview.innerHTML = "";
    insights.innerHTML = "";
    ["chartIncomeExpense", "chartNetProfit", "chartCapital", "chartCategories", "chartDailyIncome", "chartRepayments", "chartRpgProgress"]
      .forEach(id => chartEmpty(document.getElementById(id), "Оберіть коректний період дат."));
    document.getElementById("repaymentBalanceNote").textContent = "";
    return;
  }

  document.getElementById("statisticsPeriodLabel").textContent = formatRangeLabel(range);
  const allRecords = collectFinancialRecords();
  const records = allRecords.filter(item => dateInRange(item.dateKey, range));
  emptyNotice.classList.toggle("hidden", records.length > 0);
  const buckets = makeBuckets(range).map(bucket => ({
    ...bucket,
    income: 0,
    expenses: 0,
    loans: 0,
    repayments: 0,
    capitalChange: 0,
    dailyIncomeTotal: 0,
    dailyIncomeDays: 0
  }));
  const bucketIndex = new Map(buckets.map((bucket, index) => [bucket.key, index]));

  records.forEach(record => {
    const index = bucketIndex.get(bucketKeyFor(record.dateKey, buckets.length && buckets[0].key.length === 10
      ? "day"
      : buckets.length && buckets[0].key.includes("-Q") ? "quarter" : "month"));
    if (index === undefined) return;
    const bucket = buckets[index];
    if (record.kind === "income") {
      bucket.income += record.amount;
      if (record.dailyGoal) {
        bucket.dailyIncomeTotal += record.amount;
        bucket.dailyIncomeDays++;
      }
    } else if (record.kind === "expense") {
      bucket.expenses += record.amount;
    } else if (record.kind === "loan") {
      bucket.loans += record.amount;
    } else if (record.kind === "repayment") {
      bucket.repayments += record.amount;
    }
    if (record.kind === "income" || record.kind === "loan") bucket.capitalChange += record.amount;
    if (record.kind === "expense" || (record.kind === "repayment" && record.capitalAffecting)) {
      bucket.capitalChange -= record.amount;
    }
  });

  const totals = records.reduce((result, item) => {
    if (item.kind === "income") result.income += item.amount;
    if (item.kind === "expense") result.expenses += item.amount;
    if (item.kind === "loan") result.loans += item.amount;
    if (item.kind === "repayment") result.repayments += item.amount;
    if (item.kind === "income" || item.kind === "loan") result.capitalChange += item.amount;
    if (item.kind === "expense" || (item.kind === "repayment" && item.capitalAffecting)) {
      result.capitalChange -= item.amount;
    }
    return result;
  }, { income: 0, expenses: 0, loans: 0, repayments: 0, capitalChange: 0 });

  const net = totals.income - totals.expenses;
  const currentDebt = (data.debts || []).reduce((sum, debt) => sum + (Number(debt.amount) || 0), 0);
  const metrics = [
    { label: "Загальний дохід", value: money(totals.income), note: "Денний та додатковий дохід" },
    { label: "Загальні витрати", value: money(totals.expenses), note: "Без погашень боргів" },
    { label: "Чистий результат", value: money(net), note: "Доходи мінус витрати", tone: net >= 0 ? "positive" : "negative" },
    { label: "Зміна капіталу", value: money(totals.capitalChange), note: "З урахуванням позик і погашень", tone: totals.capitalChange >= 0 ? "positive" : "negative" },
    { label: "Погашення боргів", value: money(totals.repayments), note: "Окремо від звичайних витрат" },
    { label: "Борг до сплати", value: money(currentDebt), note: "Поточний залишок усіх боргів" }
  ];
  overview.innerHTML = metrics.map(metric => `
    <article class="metric-card ${metric.tone || ""}">
      <small>${metric.label}</small><strong>${metric.value}</strong><span class="metric-caption">${metric.note}</span>
    </article>
  `).join("");

  const calendarDays = calendarDayCount(range.start, range.end);
  const incomeByDay = new Map();
  records.filter(item => item.kind === "income").forEach(item => {
    incomeByDay.set(item.dateKey, (incomeByDay.get(item.dateKey) || 0) + item.amount);
  });
  const bestDay = [...incomeByDay.entries()].sort((a, b) => b[1] - a[1])[0];
  const highestExpense = records.filter(item => item.kind === "expense")
    .sort((a, b) => b.amount - a.amount)[0];
  const dailyEntries = Object.entries(data.daily || {}).filter(([key, item]) =>
    dateInRange(dateKeyFor(key), range) && Number(item && item.income) > 0
  );
  const target = Number(data.target) || 6000;
  const goalDays = dailyEntries.filter(([, item]) => Number(item.income) >= target).length;
  const goalPercent = dailyEntries.length ? goalDays / dailyEntries.length * 100 : 0;
  const expenseCategories = new Map();
  records.filter(item => item.kind === "expense").forEach(item => {
    const category = item.item.category || "📦 Інше";
    const current = expenseCategories.get(category) || { amount: 0, count: 0 };
    current.amount += item.amount;
    current.count++;
    expenseCategories.set(category, current);
  });
  const commonCategories = [...expenseCategories.entries()].sort((a, b) => b[1].count - a[1].count)
    .slice(0, 3).map(([category, value]) => `${category} (${value.count})`).join(", ");
  const averageIncome = totals.income / calendarDays;
  const averageExpenses = totals.expenses / calendarDays;
  const rangeText = range.period === "all" ? "за календарний день історії" : "за календарний день періоду";
  const insightsData = [
    { label: "Найкращий день за доходом", value: bestDay ? `${money(bestDay[1])} · ${dateFromKey(bestDay[0]).toLocaleDateString("uk-UA")}` : "Немає записів" },
    { label: "Найбільша витрата", value: highestExpense ? `${money(highestExpense.amount)} · ${highestExpense.item.category || "Інше"} · ${dateFromKey(highestExpense.dateKey).toLocaleDateString("uk-UA")}` : "Немає записів" },
    { label: "Середній дохід", value: `${money(averageIncome)} / день`, note: rangeText },
    { label: "Середні витрати", value: `${money(averageExpenses)} / день`, note: rangeText },
    { label: `Днів із ціллю ${money(target)}`, value: `${goalDays} із ${dailyEntries.length} днів із записаним доходом` },
    { label: "Виконання цілі", value: dailyEntries.length ? `${goalPercent.toFixed(0)}%` : "Недостатньо записів доходу" },
    { label: "Найчастіші категорії", value: commonCategories || "Немає записаних витрат" }
  ];
  insights.innerHTML = insightsData.map(item => `
    <div class="insight"><small>${escapeHTML(item.label)}</small><strong>${escapeHTML(item.value)}</strong>${item.note ? `<small>${escapeHTML(item.note)}</small>` : ""}</div>
  `).join("");

  const periodHasIncomeExpenses = records.some(item => item.kind === "income" || item.kind === "expense");
  renderGroupedBarChart(document.getElementById("chartIncomeExpense"), buckets, periodHasIncomeExpenses);
  renderLineChart(
    document.getElementById("chartNetProfit"),
    buckets.map(item => ({ label: item.label, value: item.income - item.expenses })),
    { hasData: periodHasIncomeExpenses, color: "#5b7fa8", label: "Чистий результат за датами" }
  );

  const capitalRecords = allRecords.filter(item =>
    item.kind === "income" || item.kind === "loan" || item.kind === "expense" ||
    (item.kind === "repayment" && item.capitalAffecting)
  );
  let capitalBefore = capitalRecords.filter(item => item.dateKey < localDateKey(range.start))
    .reduce((sum, item) => sum + ((item.kind === "income" || item.kind === "loan") ? item.amount : -item.amount), 0);
  const capitalPoints = buckets.map(bucket => {
    capitalBefore += bucket.capitalChange;
    return { label: bucket.label, value: capitalBefore };
  });
  renderLineChart(
    document.getElementById("chartCapital"),
    capitalPoints,
    {
      hasData: capitalRecords.length > 0,
      color: "#39805b",
      label: "Зміна капіталу за збереженими операціями",
      emptyMessage: "Недостатньо історичних фінансових даних для графіка капіталу."
    }
  );
  renderExpenseDonut(document.getElementById("chartCategories"), records.filter(item => item.kind === "expense"));

  const dailyIncomePoints = buckets.map(bucket => ({
    label: bucket.label,
    value: bucket.dailyIncomeDays ? bucket.dailyIncomeTotal / bucket.dailyIncomeDays : 0
  }));
  const dailyIncomeHasData = dailyEntries.length > 0;
  document.querySelector("#chartDailyIncome").closest(".chart-card").querySelector(".eyebrow").textContent =
    `ЦІЛЬ ${money(target)}`;
  renderLineChart(document.getElementById("chartDailyIncome"), dailyIncomePoints, {
    hasData: dailyIncomeHasData,
    color: "#39805b",
    goal: target,
    label: "Дохід за день та денна ціль",
    emptyMessage: "Недостатньо збережених записів денного доходу."
  });

  const repaymentRecords = records.filter(item => item.kind === "repayment");
  renderGroupedBarChart(
    document.getElementById("chartRepayments"),
    buckets.map(item => ({ ...item, income: item.repayments, expenses: 0 })),
    repaymentRecords.length > 0,
    ["Погашення", ""],
    "Погашення боргів за період"
  );
  document.getElementById("repaymentBalanceNote").textContent =
    repaymentRecords.length
      ? `Погашено за період: ${money(totals.repayments)}. Поточний залишок боргу: ${money(currentDebt)}. Історичного балансу боргу до записів немає.`
      : `Погашень у вибраному періоді не зафіксовано. Поточний залишок боргу: ${money(currentDebt)}.`;

  chartEmpty(
    document.getElementById("chartRpgProgress"),
    "У наявних даних немає повного датованого журналу XP. Графік рівня та XP не можна відновити достовірно."
  );
}

["statisticsPeriod", "statisticsFrom", "statisticsTo"].forEach(id => {
  const control = document.getElementById(id);
  control.addEventListener("input", renderStatistics);
  control.addEventListener("change", renderStatistics);
});

// ---------- РЕНДЕР ФІНАНСІВ ----------

function renderFinance() {
  const capital = calculateCapital();
  const breakdown = capitalBreakdown();

  document.getElementById("capitalValue").textContent = money(capital);

  const nextThreshold = (Math.max(0, Math.floor(capital / 5000)) + 1) * 5000;
  const progress = capital > 0 ? (capital % 5000) / 5000 * 100 : 0;

  document.getElementById("capitalProgress").textContent =
    capital < 0
      ? "Капітал нижче нуля. Наступний крок — повернутися до позитивного балансу."
      : `До наступної винагороди за капітал: ${money(nextThreshold - capital)}`;

  document.getElementById("capitalBar").style.width = `${Math.min(100, progress)}%`;
  document.getElementById("capitalXP").textContent =
    `За кожні нові 5 000 ₴ капіталу нараховується 50 XP. Уже відкрито порогів: ${data.capitalXPLevel || 0}.`;

  document.getElementById("capitalSummary").innerHTML = `
    <div><strong>${money(breakdown.dailyIncome + breakdown.extraIncome)}</strong><small>Отримані доходи</small></div>
    <div><strong>${money(breakdown.expenses)}</strong><small>Витрати</small></div>
    <div><strong>${money(breakdown.loanIncome)}</strong><small>Отримані позики</small></div>
    <div><strong>${money(breakdown.repayments)}</strong><small>Погашення боргів</small></div>
  `;

  renderExpenseStats();
  refreshHistoryCategorySelect();
  renderFinanceHistory();
  renderDebts();
  renderPayments();
  refreshCategorySelect();
}

document.getElementById("expensePeriod").addEventListener("change", renderExpenseStats);

// ---------- ІСТОРІЯ ОПЕРАЦІЙ ----------

function renderFinanceHistory() {
  const rows = [];

  Object.entries(data.daily).forEach(([date, day]) => {
    if (Number(day.income) > 0) {
      rows.push({
        date: new Date(date + "T12:00:00").toISOString(),
        title: "Денний дохід",
        detail: "Дохід із вкладки «Сьогодні»",
        amount: Number(day.income),
        type: "income",
        id: date,
        editType: "dailyIncome",
        editable: true
      });
    }
  });

  data.incomes.forEach(item => rows.push({
    date: item.date,
    title: item.name,
    detail: "Додатковий дохід",
    amount: Number(item.amount),
    type: "income",
    id: item.id,
    deletable: true
  }));

  data.loans.forEach(item => rows.push({
    date: item.date,
    title: item.source,
    detail: "Отримана позика · створено борг",
    amount: Number(item.amount),
    type: "loan"
  }));

  data.expenses.forEach(item => rows.push({
    date: item.date,
    title: item.description || item.category,
    detail: item.category,
    amount: Number(item.amount),
    type: "expense",
    category: item.category,
    id: item.id,
    deletable: true
  }));

  data.payments.forEach(item => rows.push({
    date: item.date,
    title: item.debtName,
    detail: "Погашення боргу",
    amount: Number(item.amount),
    type: "payment"
  }));

  rows.sort((a, b) => new Date(b.date) - new Date(a.date));

  const container = document.getElementById("financeHistory");
  const typeFilter = document.getElementById("historyTypeFilter").value;
  const categoryFilter = document.getElementById("historyCategoryFilter").value;
  const from = document.getElementById("historyFrom").value;
  const to = document.getElementById("historyTo").value;

  const filteredRows = rows.filter(item => {
    const dateKey = dateKeyFor(item.date);
    if (typeFilter !== "all" && item.type !== typeFilter) return false;
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    if (from && dateKey < from) return false;
    if (to && dateKey > to) return false;
    return true;
  });

  if (!filteredRows.length) {
    container.innerHTML = `<div class="empty">${rows.length ? "За заданими умовами операцій немає." : "Операцій поки немає."}</div>`;
    return;
  }

  container.innerHTML = filteredRows.slice(0, 60).map(item => {
    const date = new Date(item.date).toLocaleDateString("uk-UA");
    const sign = item.type === "income" || item.type === "loan" ? "+" : "−";
    const color = item.type === "income" || item.type === "loan" ? "var(--accent)" : "var(--red)";

    let actions = "";
    if (item.deletable || item.editable) {
      const editType = item.editType || item.type;
      actions = `<button type="button" onclick="openTransactionEditor('${editType}', '${item.id}')">Змінити</button>`;
      if (item.deletable) {
        actions += item.type === "expense"
          ? `<button type="button" class="remove" onclick="deleteExpense('${item.id}')">Видалити</button>`
          : `<button type="button" class="remove" onclick="deleteIncome('${item.id}')">Видалити</button>`;
      }
    }

    return `
      <div class="item">
        <div>
          <div class="item-name">${escapeHTML(item.title)}</div>
          <div class="item-meta">${escapeHTML(item.detail)} · ${date}</div>
        </div>
        <div class="item-actions">
          <strong style="color:${color};font-size:12px;white-space:nowrap">${sign}${money(item.amount)}</strong>
          ${actions}
        </div>
      </div>
    `;
  }).join("");
}

function refreshHistoryCategorySelect() {
  const select = document.getElementById("historyCategoryFilter");
  const selected = select.value;
  select.innerHTML = `<option value="all">Усі категорії</option>` +
    data.expenseCategories.map(category =>
      `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`
    ).join("");
  if (data.expenseCategories.includes(selected)) select.value = selected;
}

["historyTypeFilter", "historyCategoryFilter", "historyFrom", "historyTo"].forEach(id => {
  document.getElementById(id).addEventListener("input", renderFinanceHistory);
  document.getElementById(id).addEventListener("change", renderFinanceHistory);
});

// ---------- СПИСОК БОРГІВ І ПЛАТЕЖІВ ----------

function renderDebts() {
  const container = document.getElementById("debtList");
  const activeDebts = data.debts.filter(debt => Number(debt.amount) > 0);

  if (!activeDebts.length) {
    container.innerHTML = `<div class="empty">Активних боргів немає 🎉</div>`;
  } else {
    container.innerHTML = activeDebts.map(debt => `
      <div class="item">
        <div>
          <div class="item-name">${escapeHTML(debt.name)}</div>
          <div class="item-meta">${escapeHTML(debt.type || "Інше")} · ${debt.monthly ? "Плановий платіж: " + money(debt.monthly) : "Без планового платежу"}</div>
          <div class="item-meta">${Number(debt.originalAmount) > 0
            ? `Початкова сума: ${money(debt.originalAmount)}`
            : "Початкова сума не збережена в старому записі"}</div>
          <div class="reward">${money(debt.amount)}</div>
        </div>
        <div class="item-actions">
          <button class="complete" onclick="makePayment('${debt.id}')">Сплатити</button>
          <button class="remove" onclick="deleteDebt('${debt.id}')">✕</button>
        </div>
      </div>
    `).join("");
  }

  const total = activeDebts.reduce((sum, debt) => sum + Number(debt.amount || 0), 0);
  document.getElementById("debtTotal").textContent = `Загальна сума боргів: ${money(total)}`;
}

function renderPayments() {
  const container = document.getElementById("payments");

  if (!data.payments.length) {
    container.innerHTML = `<div class="empty">Платежів поки немає.</div>`;
    return;
  }

  container.innerHTML = [...data.payments].reverse().slice(0, 30).map(payment => `
    <div class="item">
      <div>
        <div class="item-name">${escapeHTML(payment.debtName)}</div>
        <div class="item-meta">${new Date(payment.date).toLocaleDateString("uk-UA")}</div>
      </div>
      <strong class="reward">−${money(payment.amount)}</strong>
    </div>
  `).join("");
}

// ---------- BODY RPG ----------

const bodyAchievements = [
  { id: "first-measurement", icon: "⚖️", name: "Перший запис", description: "Зафіксуй перше вимірювання.", condition: "Перше вимірювання", xp: 10 },
  { id: "tracking-week", icon: "🗓️", name: "Тиждень ритму", description: "Відстежуй вагу сім днів поспіль.", condition: "Серія з 7 днів", xp: 25 },
  { id: "ten-measurements", icon: "📍", name: "Десять кроків", description: "Зроби десять вимірювань.", condition: "10 записів за весь час", xp: 30 },
  { id: "first-workout", icon: "🏃", name: "Перший рух", description: "Виконай завдання з позначкою фізичної активності.", condition: "Перше тренування", xp: 15 },
  { id: "five-workouts", icon: "💪", name: "Уже звичка", description: "Виконай п'ять фізичних завдань.", condition: "5 тренувань", xp: 35 },
  { id: "tracking-month", icon: "🌿", name: "Місяць турботи", description: "Відстежуй вагу тридцять днів поспіль.", condition: "Серія з 30 днів", xp: 100 },
  { id: "first-body-milestone", icon: "✨", name: "Перший рубіж", description: "Подолай чверть шляху до фізичної цілі.", condition: "25% прогресу", xp: 30 },
  { id: "body-target", icon: "🏆", name: "Ціль досягнуто", description: "Досягни обраної цільової ваги.", condition: "100% прогресу", xp: 100 }
];

function bodyMeasurements() {
  return [...data.bodyRpg.measurements].sort((a, b) => new Date(a.date) - new Date(b.date));
}

function latestBodyMeasurement() {
  const measurements = bodyMeasurements();
  return measurements[measurements.length - 1] || null;
}

function currentBodyWeight() {
  const latest = latestBodyMeasurement();
  return latest ? Number(latest.weight) : null;
}

function currentBodyWaist() {
  const latestWaist = bodyMeasurements().reverse().find(item => Number(item.waistCm) > 0);
  return latestWaist ? Number(latestWaist.waistCm) : Number(data.bodyRpg.profile.waistCm) || null;
}

function bodyCharacterProfile() {
  return {
    ...data.bodyRpg.profile,
    currentWeight: currentBodyWeight()
  };
}

window.getBodyRpgProfile = bodyCharacterProfile;

function bodyTrackingDates() {
  return [...new Set(data.bodyRpg.measurements.map(item => dateKeyFor(item.date)).filter(Boolean))].sort();
}

function bodyStreaks() {
  const dates = bodyTrackingDates();
  if (!dates.length) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let index = 1; index < dates.length; index++) {
    const previous = dateFromKey(dates[index - 1]);
    previous.setDate(previous.getDate() + 1);
    if (localDateKey(previous) === dates[index]) run++;
    else run = 1;
    longest = Math.max(longest, run);
  }

  let current = 0;
  const today = dateFromKey(todayKey());
  const yesterday = shiftDate(today, -1);
  let expected = dates.includes(todayKey()) ? today : yesterday;
  if (!dates.includes(localDateKey(expected))) return { current, longest };
  for (let index = dates.length - 1; index >= 0; index--) {
    if (dates[index] !== localDateKey(expected)) break;
    current++;
    expected = shiftDate(expected, -1);
  }
  return { current, longest };
}

function bodyProgressPercent(weight = currentBodyWeight()) {
  const { startingWeight, targetWeight } = data.bodyRpg.profile;
  if (weight === null || weight === undefined || !Number.isFinite(Number(weight)) ||
      !Number(startingWeight) || !Number(targetWeight)) return 0;
  if (Number(startingWeight) === Number(targetWeight)) {
    return Math.abs(Number(weight) - Number(targetWeight)) < .05 ? 100 : 0;
  }
  const progress = (Number(startingWeight) - Number(weight)) /
    (Number(startingWeight) - Number(targetWeight)) * 100;
  return Math.min(100, Math.max(0, progress));
}

function awardBodyXP(id, amount, label) {
  if (data.bodyRpg.xpHistory.some(entry => entry.id === id)) return false;
  data.bodyRpg.xp += amount;
  const entry = {
    id,
    amount,
    label,
    date: new Date().toISOString()
  };
  data.bodyRpg.xpHistory.push(entry);
  addXP(amount, "body", label, {
    dedupeKey: `body:${id}`,
    relatedId: id,
    date: entry.date
  });
  return true;
}

function evaluateBodyAchievements() {
  const body = data.bodyRpg;
  const streaks = bodyStreaks();
  const progress = bodyProgressPercent();
  const workouts = body.workoutQuestIds.length;
  const measurementCount = body.lifetimeMeasurements;
  const conditions = {
    "first-measurement": measurementCount >= 1,
    "tracking-week": streaks.longest >= 7,
    "ten-measurements": measurementCount >= 10,
    "first-workout": workouts >= 1,
    "five-workouts": workouts >= 5,
    "tracking-month": streaks.longest >= 30,
    "first-body-milestone": progress >= 25,
    "body-target": progress >= 100
  };

  bodyAchievements.forEach(item => {
    if (!conditions[item.id] || body.unlockedAchievements.includes(item.id)) return;
    body.unlockedAchievements.push(item.id);
    awardBodyXP(`achievement:${item.id}`, item.xp, `Досягнення: ${item.name}`);
  });

  [25, 50, 75, 100].forEach(milestone => {
    const id = `weight-progress-${milestone}`;
    if (progress < milestone || body.unlockedMilestones.includes(id)) return;
    body.unlockedMilestones.push(id);
    awardBodyXP(`milestone:${id}`, milestone === 100 ? 40 : 15, `Рубіж прогресу: ${milestone}%`);
  });
}

function formatBodyWeight(value) {
  if (!Number.isFinite(Number(value)) || Number(value) <= 0) return "—";
  return `${new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 1 }).format(Number(value))} кг`;
}

function formatBodyDate(value, options = { day: "numeric", month: "short", year: "numeric" }) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Невідома дата" : date.toLocaleDateString("uk-UA", options);
}

function saveBodyProfile(event) {
  event.preventDefault();
  const height = document.getElementById("bodyHeight").value;
  const startingWeight = document.getElementById("bodyStartingWeightInput").value;
  const targetWeight = document.getElementById("bodyTargetWeightInput").value;
  const waist = document.getElementById("bodyProfileWaist").value;
  const startingWaist = document.getElementById("bodyStartingWaist").value;
  const targetWaist = document.getElementById("bodyTargetWaist").value;
  const workoutGoal = Number(document.getElementById("bodyWeeklyWorkoutGoal").value) || 3;
  const optionalFields = [
    [height, 100, 250, "Перевір зріст: допустимий діапазон — 100–250 см."],
    [startingWeight, 20, 500, "Перевір початкову вагу: допустимий діапазон — 20–500 кг."],
    [targetWeight, 20, 500, "Перевір цільову вагу: допустимий діапазон — 20–500 кг."],
    [waist, 20, 250, "Перевір вимір талії: допустимий діапазон — 20–250 см."],
    [startingWaist, 20, 250, "Перевір початкову талію: допустимий діапазон — 20–250 см."],
    [targetWaist, 20, 250, "Перевір ціль талії: допустимий діапазон — 20–250 см."]
  ];
  const invalid = optionalFields.find(([value, min, max]) =>
    value && (!Number.isFinite(Number(value)) || Number(value) < min || Number(value) > max)
  );
  if (invalid) {
    showToast(invalid[3]);
    return;
  }
  if (!Number.isInteger(workoutGoal) || workoutGoal < 1 || workoutGoal > 21) {
    showToast("Ціль тренувань має бути від 1 до 21 на тиждень.");
    return;
  }

  const profile = data.bodyRpg.profile;
  profile.heightCm = height ? Number(height) : null;
  profile.startingWeight = startingWeight ? Number(startingWeight) : null;
  profile.targetWeight = targetWeight ? Number(targetWeight) : null;
  profile.waistCm = waist ? Number(waist) : null;
  profile.startingWaistCm = startingWaist ? Number(startingWaist) : null;
  profile.targetWaistCm = targetWaist ? Number(targetWaist) : null;
  profile.physique = document.getElementById("bodyPhysique").value;
  profile.trackingStart = document.getElementById("bodyTrackingStart").value || todayKey();
  profile.weeklyWorkoutGoal = workoutGoal;
  evaluateBodyAchievements();
  save();
  showToast("Фізичний профіль збережено!");
}

function recordBodyWeight() {
  const weight = Number(document.getElementById("bodyWeightInput").value);
  const waistValue = document.getElementById("bodyWaistInput").value;
  const waist = waistValue ? Number(waistValue) : null;
  if (!Number.isFinite(weight) || weight < 20 || weight > 500) {
    showToast("Введи вагу в межах 20–500 кг.");
    return;
  }
  if (waist !== null && (!Number.isFinite(waist) || waist < 20 || waist > 250)) {
    showToast("Введи вимір талії в межах 20–250 см.");
    return;
  }
  const dateKey = todayKey();
  if (data.bodyRpg.measurements.some(item => dateKeyFor(item.date) === dateKey)) {
    showToast("На сьогодні вже є запис. Зміни його в історії вимірювань.");
    return;
  }

  const measurement = {
    id: crypto.randomUUID(),
    weight,
    waistCm: waist,
    date: new Date().toISOString()
  };
  data.bodyRpg.measurements.push(measurement);
  data.bodyRpg.lifetimeMeasurements++;
  data.bodyRpg.profile.startingWeight ??= weight;
  data.bodyRpg.profile.trackingStart ||= dateKey;
  if (waist !== null) data.bodyRpg.profile.waistCm = waist;

  if (!data.bodyRpg.awardedTrackingDates.includes(dateKey)) {
    data.bodyRpg.awardedTrackingDates.push(dateKey);
    awardBodyXP(`tracking:${dateKey}`, 5, "Щоденне вимірювання");
  }
  evaluateBodyAchievements();
  save();
  showToast("Вимірювання записано!");
}

function openBodyMeasurementEditor(id) {
  const measurement = data.bodyRpg.measurements.find(item => item.id === id);
  if (!measurement) return;
  document.getElementById("bodyMeasurementId").value = id;
  document.getElementById("editBodyWeight").value = measurement.weight;
  document.getElementById("editBodyWaist").value = measurement.waistCm || "";
  document.getElementById("bodyMeasurementEditDate").textContent =
    `Дата й час запису залишаться без змін: ${new Date(measurement.date).toLocaleString("uk-UA")}`;
  document.getElementById("bodyMeasurementEditor").showModal();
}

function closeBodyMeasurementEditor() {
  document.getElementById("bodyMeasurementEditor").close();
}

document.getElementById("closeBodyMeasurementEditor").addEventListener("click", closeBodyMeasurementEditor);
document.getElementById("cancelBodyMeasurementEdit").addEventListener("click", closeBodyMeasurementEditor);
document.getElementById("saveBodyMeasurementEdit").addEventListener("click", () => {
  const id = document.getElementById("bodyMeasurementId").value;
  const measurement = data.bodyRpg.measurements.find(item => item.id === id);
  const weight = Number(document.getElementById("editBodyWeight").value);
  const waistValue = document.getElementById("editBodyWaist").value;
  const waist = waistValue ? Number(waistValue) : null;
  if (!measurement || !Number.isFinite(weight) || weight < 20 || weight > 500 ||
      (waist !== null && (!Number.isFinite(waist) || waist < 20 || waist > 250))) {
    showToast("Перевір вагу та вимір талії.");
    return;
  }
  measurement.weight = weight;
  measurement.waistCm = waist;
  if (waist !== null && measurement === latestBodyMeasurement()) data.bodyRpg.profile.waistCm = waist;
  evaluateBodyAchievements();
  closeBodyMeasurementEditor();
  save();
  showToast("Вимірювання оновлено без повторного нарахування XP.");
});

function deleteBodyMeasurement(id) {
  const measurement = data.bodyRpg.measurements.find(item => item.id === id);
  if (!measurement || !confirm("Видалити це вимірювання? Уже зароблений XP тіла залишиться.")) return;
  data.bodyRpg.measurements = data.bodyRpg.measurements.filter(item => item.id !== id);
  evaluateBodyAchievements();
  save();
  showToast("Вимірювання видалено.");
}

function renderBodyWeightChart() {
  const container = document.getElementById("bodyWeightChart");
  const period = document.getElementById("bodyWeightPeriod").value;
  const all = bodyMeasurements();
  let measurements = all;
  if (period !== "all") {
    const days = { week: 7, month: 30, "3months": 90, "6months": 183, year: 365 }[period] || 30;
    const start = shiftDate(dateFromKey(todayKey()), -(days - 1));
    const startKey = localDateKey(start);
    measurements = all.filter(item => dateKeyFor(item.date) >= startKey);
  }
  if (!measurements.length) {
    container.innerHTML = `<div class="body-chart-empty">Ще немає вимірювань за цей період. Додай запис, щоб побачити реальну динаміку.</div>`;
    return;
  }

  const width = 360;
  const height = 205;
  const plot = { left: 42, top: 18, width: 302, height: 145 };
  const values = measurements.map(item => Number(item.weight));
  const min = Math.floor(Math.min(...values) - .8);
  const max = Math.ceil(Math.max(...values) + .8);
  const range = max - min || 1;
  const x = index => plot.left + (measurements.length === 1
    ? plot.width / 2
    : index * plot.width / (measurements.length - 1));
  const y = value => plot.top + (max - value) / range * plot.height;
  const parts = [];
  for (let index = 0; index <= 2; index++) {
    const value = max - range * index / 2;
    const lineY = plot.top + plot.height * index / 2;
    parts.push(`<line class="body-chart-grid" x1="${plot.left}" y1="${lineY}" x2="${plot.left + plot.width}" y2="${lineY}"/>`);
    parts.push(`<text class="body-chart-label" x="${plot.left - 7}" y="${lineY + 3}" text-anchor="end">${value.toFixed(1)}</text>`);
  }
  if (measurements.length > 1) {
    parts.push(`<polyline class="body-chart-line" points="${measurements.map((item, index) => `${x(index)},${y(item.weight)}`).join(" ")}"/>`);
  }
  measurements.forEach((item, index) => {
    const hint = `${formatBodyDate(item.date)} · ${formatBodyWeight(item.weight)}${item.waistCm ? ` · талія ${item.waistCm} см` : ""}`;
    parts.push(`<circle class="body-chart-point" cx="${x(index)}" cy="${y(item.weight)}" r="4.5" tabindex="0" role="img" aria-label="${escapeHTML(hint)}" data-tip="${escapeHTML(hint)}"><title>${escapeHTML(hint)}</title></circle>`);
  });
  const labelIndexes = new Set([0, measurements.length - 1]);
  for (let index = Math.ceil(measurements.length / 4); index < measurements.length - 1; index += Math.ceil(measurements.length / 4)) {
    labelIndexes.add(index);
  }
  [...labelIndexes].forEach(index => {
    parts.push(`<text class="body-chart-label" x="${x(index)}" y="${height - 13}" text-anchor="middle">${escapeHTML(formatBodyDate(measurements[index].date, { day: "numeric", month: "short" }))}</text>`);
  });
  container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Графік фактичних вимірювань ваги">${parts.join("")}</svg>`;
  installChartTooltips(container);
}

function renderBodyAchievements() {
  const unlocked = new Set(data.bodyRpg.unlockedAchievements);
  document.getElementById("bodyAchievements").innerHTML = bodyAchievements.map(item => {
    const isUnlocked = unlocked.has(item.id);
    return `<article class="body-achievement ${isUnlocked ? "unlocked" : "locked"}" aria-label="${isUnlocked ? "Відкрито" : "Ще не відкрито"}: ${escapeHTML(item.name)}">
      <span class="body-achievement-icon" aria-hidden="true">${isUnlocked ? item.icon : "🔒"}</span>
      <strong>${escapeHTML(item.name)}</strong>
      <small>${escapeHTML(isUnlocked ? item.description : item.condition)} · +${item.xp} XP тіла</small>
    </article>`;
  }).join("");
}

function renderBodyGoals(progress, streak, currentWeight) {
  const profile = data.bodyRpg.profile;
  const rows = [];
  if (Number(profile.targetWeight) > 0) {
    rows.push({
      label: "Цільова вага",
      value: `${formatBodyWeight(currentWeight)} / ${formatBodyWeight(profile.targetWeight)}`,
      percent: progress
    });
  } else {
    rows.push({ label: "Цільова вага", value: "Вкажи ціль у фізичному профілі", percent: 0 });
  }
  if (Number(profile.targetWaistCm) > 0 && Number(profile.startingWaistCm) > 0) {
    const currentWaist = currentBodyWaist();
    const waistProgress = currentWaist
      ? Number(profile.startingWaistCm) === Number(profile.targetWaistCm)
        ? (currentWaist <= Number(profile.targetWaistCm) ? 100 : 0)
        : Math.min(100, Math.max(0, (Number(profile.startingWaistCm) - currentWaist) /
          (Number(profile.startingWaistCm) - Number(profile.targetWaistCm)) * 100))
      : 0;
    rows.push({
      label: "Ціль талії",
      value: currentWaist ? `${currentWaist} / ${profile.targetWaistCm} см` : "Запиши вимір талії",
      percent: waistProgress
    });
  }
  const recentWorkoutCount = data.bodyRpg.workoutQuestIds.filter(id => {
    const quest = data.done.find(item => item.id === id);
    return quest && quest.completedAt && dateKeyFor(quest.completedAt) >= localDateKey(shiftDate(dateFromKey(todayKey()), -6));
  }).length;
  rows.push({
    label: "Тренування цього тижня",
    value: `${recentWorkoutCount} / ${profile.weeklyWorkoutGoal}`,
    percent: recentWorkoutCount / profile.weeklyWorkoutGoal * 100
  });
  rows.push({
    label: "Серія вимірювань",
    value: `${streak} ${streak === 1 ? "день" : "днів"} поспіль`,
    percent: Math.min(100, streak / 7 * 100)
  });
  document.getElementById("bodyGoals").innerHTML = rows.map(row => `
    <div class="body-goal-row">
      <div><span>${escapeHTML(row.label)}</span><strong>${escapeHTML(row.value)}</strong></div>
      <div class="progress-track"><div class="body-goal-bar" style="width:${Math.min(100, Math.max(0, row.percent))}%"></div></div>
    </div>
  `).join("");
}

function renderBodyRpg() {
  const profile = data.bodyRpg.profile;
  const currentWeight = currentBodyWeight();
  const start = Number(profile.startingWeight) || null;
  const target = Number(profile.targetWeight) || null;
  const progress = bodyProgressPercent(currentWeight);
  const streak = bodyStreaks().current;
  const level = Math.floor(data.bodyRpg.xp / 100) + 1;
  const xpInLevel = data.bodyRpg.xp % 100;
  const progressLabel = start && target
    ? `${progress.toFixed(0)}% шляху до ${formatBodyWeight(target)}`
    : "Заповни початкову та цільову вагу у фізичному профілі.";
  const milestones = [25, 50, 75, 100];
  const nextMilestone = milestones.find(value => value > progress);

  document.getElementById("bodyCurrentWeight").textContent = formatBodyWeight(currentWeight);
  document.getElementById("bodyStartingWeight").textContent = formatBodyWeight(start);
  document.getElementById("bodyTargetWeight").textContent = formatBodyWeight(target);
  document.getElementById("bodyWeightChange").textContent = currentWeight && start
    ? `${currentWeight - start > 0 ? "+" : ""}${(currentWeight - start).toLocaleString("uk-UA", { maximumFractionDigits: 1 })} кг`
    : "—";
  document.getElementById("bodyProgressLabel").textContent = progressLabel;
  document.getElementById("bodyGoalBar").style.width = `${progress}%`;
  document.getElementById("bodyNextMilestone").textContent =
    data.bodyRpg.measurements.length === 0
      ? "Запиши перше вимірювання"
      : !target || !start
        ? "Вкажи початкову та цільову вагу"
        : nextMilestone
          ? `${nextMilestone}% шляху до цілі`
          : "Цільову вагу досягнуто";
  const heightM = Number(profile.heightCm) / 100;
  const bmi = currentWeight && heightM > 0 ? currentWeight / (heightM * heightM) : null;
  document.getElementById("bodyBmiNote").textContent = bmi
    ? `ІМТ ${bmi.toFixed(1)} — приблизний орієнтир, не оцінка складу тіла.`
    : "ІМТ з'явиться після запису ваги та зросту. Це приблизний орієнтир, не оцінка складу тіла.";
  document.getElementById("bodyLevel").textContent = level;
  document.getElementById("bodyXpLabel").textContent = `${xpInLevel} / 100 XP до рівня ${level + 1}`;
  document.getElementById("bodyXpTotal").textContent = `${data.bodyRpg.xp} XP`;
  document.getElementById("bodyXpBar").style.width = `${xpInLevel}%`;
  document.getElementById("bodyPhysiqueLabel").textContent = BODY_PHYSIQUES[profile.physique] || BODY_PHYSIQUES.average;

  document.getElementById("bodyHeight").value = profile.heightCm || "";
  document.getElementById("bodyStartingWeightInput").value = profile.startingWeight || "";
  document.getElementById("bodyTargetWeightInput").value = profile.targetWeight || "";
  document.getElementById("bodyProfileWaist").value = currentBodyWaist() || "";
  document.getElementById("bodyStartingWaist").value = profile.startingWaistCm || "";
  document.getElementById("bodyTargetWaist").value = profile.targetWaistCm || "";
  document.getElementById("bodyPhysique").value = profile.physique;
  document.getElementById("bodyTrackingStart").value = profile.trackingStart || "";
  document.getElementById("bodyWeeklyWorkoutGoal").value = profile.weeklyWorkoutGoal;
  document.getElementById("bodyWeightInput").value = currentWeight || "";
  document.getElementById("bodyWaistInput").value = currentBodyWaist() || "";
  const measuredToday = data.bodyRpg.measurements.some(item => dateKeyFor(item.date) === todayKey());
  document.getElementById("bodyTrackingHint").textContent = measuredToday
    ? "Сьогоднішній запис уже є. За потреби зміни його в історії — XP повторно не нараховується."
    : "Одне вимірювання на день. Запис дає невелику винагороду лише першого разу за цей день.";

  if (profile.trackingStart) {
    const elapsed = Math.max(1, calendarDayCount(dateFromKey(profile.trackingStart), dateFromKey(todayKey())));
    document.getElementById("bodyProgressLabel").textContent =
      `${progressLabel} · відстеження ${elapsed} ${elapsed === 1 ? "день" : "днів"}`;
  }
  renderBodyGoals(progress, streak, currentWeight);
  renderBodyAchievements();
  renderBodyWeightChart();

  const history = document.getElementById("bodyMeasurementHistory");
  const measurements = [...bodyMeasurements()].reverse();
  history.innerHTML = measurements.length
    ? measurements.map(item => `
      <div class="body-history-row">
        <div class="body-history-main">
          <strong>${formatBodyWeight(item.weight)}${item.waistCm ? ` · талія ${Number(item.waistCm).toLocaleString("uk-UA")} см` : ""}</strong>
          <small>${new Date(item.date).toLocaleString("uk-UA")}</small>
        </div>
        <div class="body-history-actions">
          <button type="button" onclick="openBodyMeasurementEditor('${item.id}')">Змінити</button>
          <button type="button" class="remove" onclick="deleteBodyMeasurement('${item.id}')">Видалити</button>
        </div>
      </div>
    `).join("")
    : `<div class="empty">Історія порожня. Перше вимірювання стане початком твоєї хроніки.</div>`;

  const xpHistory = [...data.bodyRpg.xpHistory].reverse().slice(0, 12);
  document.getElementById("bodyXpHistory").innerHTML = xpHistory.length
    ? xpHistory.map(item => `
      <div class="body-xp-row"><span>${escapeHTML(item.label || "Нагорода РПГ тіла")}<br><small class="item-meta">${formatBodyDate(item.date)}</small></span><strong>+${item.amount} XP</strong></div>
    `).join("")
    : `<div class="empty">Нагород ще немає. Перший запис ваги принесе +5 XP тіла.</div>`;

  if (window.bodyCharacterScene) window.bodyCharacterScene.update(bodyCharacterProfile());
}

document.getElementById("bodyProfileForm").addEventListener("submit", saveBodyProfile);
document.getElementById("recordBodyWeight").addEventListener("click", recordBodyWeight);
document.getElementById("bodyWeightPeriod").addEventListener("change", renderBodyWeightChart);

// ---------- ТРЕНЕР ЗВИЧОК І ЄДИНИЙ ГАМАНЕЦЬ XP ----------

const HABIT_XP_CONFIG = Object.freeze({
  streakMilestoneDays: 7,
  streakMilestoneXP: 35,
  challengeCompletionXP: 25
});
const HABIT_WEEKDAY_NAMES = ["Нд", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const HABIT_FILTERS = new Set(["all", "active", "done", "streak", "paused"]);

function habitDateLabel(dateKey, options = { day: "numeric", month: "short" }) {
  return isDateKey(dateKey) ? dateFromKey(dateKey).toLocaleDateString("uk-UA", options) : "Невідома дата";
}

function habitScheduleForDate(habit, dateKey) {
  let schedule = habit.scheduleHistory[0]?.weekdays || habit.weekdays;
  for (const entry of habit.scheduleHistory) {
    if (entry.effectiveFrom > dateKey) break;
    schedule = entry.weekdays;
  }
  return schedule;
}

function habitPausedOn(habit, dateKey) {
  return habit.pausePeriods.some(period =>
    period.startDate <= dateKey && (!period.endDate || dateKey <= period.endDate)
  );
}

function habitScheduledOn(habit, dateKey) {
  if (!isDateKey(dateKey) || dateKey < habit.createdDate || habitPausedOn(habit, dateKey)) return false;
  return habitScheduleForDate(habit, dateKey).includes(dateFromKey(dateKey).getDay());
}

function habitCompletionsFor(habit, fromDate = "") {
  return new Set(data.habitRpg.completions
    .filter(item => item.habitId === habit.id && item.date <= todayKey() &&
      (!fromDate || item.date >= fromDate))
    .map(item => item.date));
}

function habitCurrentStreak(habit, fromDate = "") {
  const completed = habitCompletionsFor(habit, fromDate);
  if (!completed.size) return 0;
  const ordered = [...completed].sort();
  const latest = ordered[ordered.length - 1];
  const today = todayKey();
  let check = shiftDate(dateFromKey(latest), 1);
  while (localDateKey(check) < today) {
    const key = localDateKey(check);
    if (habitScheduledOn(habit, key) && !completed.has(key)) return 0;
    check = shiftDate(check, 1);
  }

  let streak = 1;
  check = shiftDate(dateFromKey(latest), -1);
  const earliest = fromDate || habit.createdDate;
  while (localDateKey(check) >= earliest) {
    const key = localDateKey(check);
    if (habitScheduledOn(habit, key)) {
      if (!completed.has(key)) break;
      streak++;
    }
    check = shiftDate(check, -1);
  }
  return streak;
}

function habitLongestStreak(habit) {
  const dates = [...habitCompletionsFor(habit)].sort();
  if (!dates.length) return 0;
  const completed = new Set(dates);
  let longest = 1;
  let run = 1;
  for (let index = 1; index < dates.length; index++) {
    let uninterrupted = true;
    let cursor = shiftDate(dateFromKey(dates[index - 1]), 1);
    while (localDateKey(cursor) < dates[index]) {
      const key = localDateKey(cursor);
      if (habitScheduledOn(habit, key) && !completed.has(key)) {
        uninterrupted = false;
        break;
      }
      cursor = shiftDate(cursor, 1);
    }
    run = uninterrupted ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return longest;
}

function habitWeekdaysLabel(weekdays) {
  return weekdays.length === 7
    ? "Щодня"
    : weekdays.map(day => HABIT_WEEKDAY_NAMES[day]).join(", ");
}

function habitRewardKey(name) {
  return name.trim().toLocaleLowerCase("uk-UA").replace(/\s+/g, " ");
}

function habitStreakClaimKey(rewardKey, days) {
  return `${rewardKey}:streak:${days}`;
}

function saveHabitChange(snapshot) {
  if (save()) return true;
  data = JSON.parse(snapshot);
  render();
  return false;
}

function completeHabit(id) {
  const habit = data.habitRpg.habits.find(item => item.id === id);
  if (!habit || habit.paused || !habitScheduledOn(habit, todayKey())) return;
  const priorCompletions = habitCompletionsFor(habit);
  if (priorCompletions.has(todayKey())) return;

  const snapshot = JSON.stringify(data);
  const previousStreak = habitCurrentStreak(habit);
  const completion = {
    id: `${habit.id}:${todayKey()}`,
    habitId: habit.id,
    habitRewardKey: habit.rewardKey,
    name: habit.name,
    date: todayKey(),
    completedAt: new Date().toISOString(),
    weekdays: habitScheduleForDate(habit, todayKey())
  };
  data.habitRpg.completions.push(completion);
  if (habit.legacyDailyKey) {
    todayData()[habit.legacyDailyKey] = true;
    if (habit.legacyDailyKey === "morning" || habit.legacyDailyKey === "evening") {
      const activityName = habit.legacyDailyKey === "morning" ? "Ранкова зарядка" : "Вечірня зарядка";
      awardBodyXP(`activity:${todayKey()}:${habit.legacyDailyKey}`, 2, activityName);
    }
  }
  const currentStreak = habitCurrentStreak(habit);
  const firstMilestone = Math.floor(previousStreak / HABIT_XP_CONFIG.streakMilestoneDays + 1) *
    HABIT_XP_CONFIG.streakMilestoneDays;
  const earnedMilestones = [];

  for (let days = firstMilestone; days <= currentStreak; days += HABIT_XP_CONFIG.streakMilestoneDays) {
    const claimKey = habitStreakClaimKey(habit.rewardKey, days);
    if (data.habitRpg.milestoneClaims.includes(claimKey)) continue;
    data.habitRpg.milestoneClaims.push(claimKey);
    const awarded = addXP(
      HABIT_XP_CONFIG.streakMilestoneXP,
      "habit",
      `Стрік «${habit.name}»: ${days} запланованих днів`,
      { dedupeKey: `habit:${claimKey}`, relatedId: habit.id, date: completion.completedAt }
    );
    if (awarded) earnedMilestones.push(days);
  }

  const completedChallenges = completeHabitChallenges(habit, completion, earnedMilestones);
  if (!saveHabitChange(snapshot)) return;
  if (earnedMilestones.length) {
    showToast(`Чудово! Стрік ${earnedMilestones.join(", ")} днів · +${earnedMilestones.length * HABIT_XP_CONFIG.streakMilestoneXP} XP`);
  } else if (completedChallenges.some(item => item.xpAwarded > 0)) {
    showToast(`Звичку відмічено. Челендж виконано · +${completedChallenges.reduce((sum, item) => sum + item.xpAwarded, 0)} XP`);
  } else if (currentStreak > 0) {
    const remainder = currentStreak % HABIT_XP_CONFIG.streakMilestoneDays;
    const daysLeft = remainder ? HABIT_XP_CONFIG.streakMilestoneDays - remainder : HABIT_XP_CONFIG.streakMilestoneDays;
    showToast(daysLeft <= 2 ? `Звичку відмічено. Ще ${daysLeft} дні до нагороди!` : "Звичку відмічено. Продовжуй у своєму темпі!");
  } else {
    showToast("Звичку відмічено!");
  }
}

function completeHabitChallenges(habit, completion, earnedMilestones) {
  const completed = [];
  for (const challenge of data.habitRpg.challenges) {
    if (challenge.completedDate || challenge.habitId !== habit.id) continue;
    const progress = habitCurrentStreak(habit, challenge.startedDate);
    if (progress < challenge.targetDays) continue;

    challenge.completedDate = completion.date;
    const sameStreakMilestone = earnedMilestones.includes(habitCurrentStreak(habit));
    if (!sameStreakMilestone) {
      const claimKey = `challenge:${habit.rewardKey}:${challenge.targetDays}`;
      if (data.xpClaims.includes(claimKey)) {
        challenge.xpAwarded = 0;
      } else {
        challenge.xpAwarded = HABIT_XP_CONFIG.challengeCompletionXP;
        addXP(
          challenge.xpAwarded,
          "challenge",
          `Челендж ${challenge.targetDays} днів: ${habit.name}`,
          { dedupeKey: claimKey, relatedId: challenge.id, date: completion.completedAt }
        );
      }
    }
    completed.push(challenge);
  }
  return completed;
}

function resetHabitForm() {
  document.getElementById("habitForm").reset();
  document.getElementById("habitId").value = "";
  document.getElementById("habitFormHeading").textContent = "Створи свій ритм";
  document.getElementById("saveHabit").textContent = "Додати звичку";
  document.getElementById("cancelHabitEdit").classList.add("hidden");
  document.getElementById("habitReminderTime").disabled = true;
  document.querySelectorAll(".habit-weekday").forEach(input => { input.checked = true; });
}

function editHabit(id) {
  const habit = data.habitRpg.habits.find(item => item.id === id);
  if (!habit) return;
  document.getElementById("habitId").value = habit.id;
  document.getElementById("habitName").value = habit.name;
  document.getElementById("habitDescription").value = habit.description;
  document.getElementById("habitIcon").value = habit.icon;
  document.getElementById("habitCategory").value = habit.category;
  document.getElementById("habitReminderEnabled").checked = habit.reminderEnabled;
  document.getElementById("habitReminderTime").disabled = !habit.reminderEnabled;
  document.getElementById("habitReminderTime").value = habit.reminderTime;
  document.querySelectorAll(".habit-weekday").forEach(input => {
    input.checked = habit.weekdays.includes(Number(input.value));
  });
  document.getElementById("habitFormHeading").textContent = "Редагувати звичку";
  document.getElementById("saveHabit").textContent = "Зберегти зміни";
  document.getElementById("cancelHabitEdit").classList.remove("hidden");
  document.getElementById("habitForm").scrollIntoView({ behavior: "smooth", block: "center" });
}

document.getElementById("habitForm").addEventListener("submit", event => {
  event.preventDefault();
  const id = document.getElementById("habitId").value;
  const name = document.getElementById("habitName").value.trim();
  const weekdays = [...document.querySelectorAll(".habit-weekday:checked")]
    .map(input => Number(input.value)).sort((a, b) => a - b);
  if (!name || !weekdays.length) {
    showToast("Вкажи назву звички та обери хоча б один день.");
    return;
  }
  const fields = {
    name,
    description: document.getElementById("habitDescription").value.trim(),
    icon: document.getElementById("habitIcon").value,
    category: document.getElementById("habitCategory").value,
    weekdays,
    reminderEnabled: document.getElementById("habitReminderEnabled").checked,
    reminderTime: document.getElementById("habitReminderTime").value || "20:00"
  };
  const snapshot = JSON.stringify(data);

  if (id) {
    const habit = data.habitRpg.habits.find(item => item.id === id);
    if (!habit) {
      showToast("Цю звичку вже видалено.");
      resetHabitForm();
      return;
    }
    Object.assign(habit, fields);
    habit.scheduleHistory = habit.scheduleHistory.filter(item => item.effectiveFrom < todayKey());
    habit.scheduleHistory.push({ effectiveFrom: todayKey(), weekdays: [...weekdays] });
    habit.scheduleHistory.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    if (!saveHabitChange(snapshot)) return;
    resetHabitForm();
    showToast("Звичку оновлено. Історичні нагороди не змінено.");
    return;
  }

  const rewardKey = habitRewardKey(name);
  data.habitRpg.habits.push({
    id: crypto.randomUUID(),
    rewardKey,
    ...fields,
    scheduleHistory: [{ effectiveFrom: todayKey(), weekdays: [...weekdays] }],
    createdDate: todayKey(),
    paused: false,
    pausePeriods: []
  });
  if (!saveHabitChange(snapshot)) return;
  resetHabitForm();
  showToast("Звичку створено. Нагорода нараховується за послідовні заплановані дні.");
});

document.getElementById("cancelHabitEdit").addEventListener("click", resetHabitForm);
document.getElementById("habitReminderEnabled").addEventListener("change", event => {
  document.getElementById("habitReminderTime").disabled = !event.target.checked;
});
document.getElementById("habitFilter").addEventListener("change", renderHabitCoach);
document.getElementById("habitStatsPeriod").addEventListener("change", renderHabitCoach);

function toggleHabitPause(habit) {
  const today = todayKey();
  const snapshot = JSON.stringify(data);
  if (!habit.paused) {
    habit.paused = true;
    habit.pausePeriods.push({ startDate: today, endDate: "" });
  } else {
    habit.paused = false;
    const period = [...habit.pausePeriods].reverse().find(item => !item.endDate);
    if (period) {
      const yesterday = localDateKey(shiftDate(dateFromKey(today), -1));
      if (period.startDate >= today) {
        habit.pausePeriods = habit.pausePeriods.filter(item => item !== period);
      } else {
        period.endDate = yesterday;
      }
    }
  }
  if (!saveHabitChange(snapshot)) return;
  showToast(habit.paused ? "Звичку призупинено без втрати історії." : "Звичку відновлено. Радий бачити тебе знову!");
}

document.getElementById("habitList").addEventListener("click", event => {
  const button = event.target.closest("button[data-habit-action]");
  if (!button) return;
  const habit = data.habitRpg.habits.find(item => item.id === button.dataset.habitId);
  if (!habit) return;
  switch (button.dataset.habitAction) {
    case "complete":
      completeHabit(habit.id);
      break;
    case "edit":
      editHabit(habit.id);
      break;
    case "pause":
      toggleHabitPause(habit);
      break;
    case "delete":
      if (!confirm(`Видалити звичку «${habit.name}»? Її історія та вже отримані нагороди залишаться.`)) return;
      {
        const snapshot = JSON.stringify(data);
        data.habitRpg.habits = data.habitRpg.habits.filter(item => item.id !== habit.id);
        if (!saveHabitChange(snapshot)) return;
      }
      showToast("Звичку видалено. Історія нагород збережена.");
      break;
  }
});

document.getElementById("habitChallengeForm").addEventListener("submit", event => {
  event.preventDefault();
  const habit = data.habitRpg.habits.find(item => item.id === document.getElementById("challengeHabit").value);
  const targetDays = Number(document.getElementById("challengeDays").value);
  if (!habit || habit.paused || ![7, 14, 30].includes(targetDays)) {
    showToast("Оберіть активну звичку та тривалість челенджу.");
    return;
  }
  const claimKey = `${habit.rewardKey}:${targetDays}`;
  if (data.habitRpg.challengeClaims.includes(claimKey) ||
      data.habitRpg.challenges.some(item => item.habitId === habit.id && item.targetDays === targetDays && !item.completedDate)) {
    showToast("Такий челендж для цієї звички вже був розпочатий.");
    return;
  }
  const snapshot = JSON.stringify(data);
  data.habitRpg.challengeClaims.push(claimKey);
  data.habitRpg.challenges.push({
    id: crypto.randomUUID(),
    habitId: habit.id,
    habitRewardKey: habit.rewardKey,
    targetDays,
    startedDate: habitCompletionsFor(habit).has(todayKey())
      ? localDateKey(shiftDate(dateFromKey(todayKey()), 1))
      : todayKey(),
    completedDate: "",
    xpAwarded: 0
  });
  if (!saveHabitChange(snapshot)) return;
  showToast(`Челендж розпочато. Потенційна винагорода — ${HABIT_XP_CONFIG.challengeCompletionXP} XP.`);
});

function habitPeriodStart(days) {
  if (days === "all") {
    const dates = data.habitRpg.completions.map(item => item.date)
      .concat(data.habitRpg.habits.map(item => item.createdDate))
      .filter(isDateKey);
    return dates.sort()[0] || todayKey();
  }
  return localDateKey(shiftDate(dateFromKey(todayKey()), -(Number(days) - 1)));
}

function habitScheduledStats(habit, start, end = todayKey()) {
  const completedDates = habitCompletionsFor(habit);
  let scheduled = 0;
  let completed = 0;
  let cursor = dateFromKey(start);
  const stop = dateFromKey(end);
  while (cursor <= stop) {
    const key = localDateKey(cursor);
    if (habitScheduledOn(habit, key)) {
      scheduled++;
      if (completedDates.has(key)) completed++;
    }
    cursor = shiftDate(cursor, 1);
  }
  return { scheduled, completed, rate: scheduled ? completed / scheduled * 100 : 0 };
}

function renderHabitCalendar() {
  const container = document.getElementById("habitWeekCalendar");
  const today = todayKey();
  const active = data.habitRpg.habits;
  const cells = [];
  for (let offset = -6; offset <= 0; offset++) {
    const key = localDateKey(shiftDate(dateFromKey(today), offset));
    let scheduled = 0;
    let completed = 0;
    for (const habit of active) {
      if (!habitScheduledOn(habit, key)) continue;
      scheduled++;
      if (habitCompletionsFor(habit).has(key)) completed++;
    }
    const missed = key < today ? scheduled - completed : 0;
    const rest = active.length - scheduled;
    const milestones = data.xpTransactions.filter(item =>
      item.source === "habit" && item.type === "earned" &&
      item.description.startsWith("Стрік") && dateKeyFor(item.date) === key
    ).length;
    const isToday = key === today;
    cells.push(`<div class="habit-week-day ${isToday ? "today" : ""}">
      <strong>${HABIT_WEEKDAY_NAMES[dateFromKey(key).getDay()]}${isToday ? " · сьогодні" : ""}</strong>
      <small>${habitDateLabel(key)}</small>
      <div class="habit-week-dots" aria-hidden="true">
        ${Array.from({ length: Math.min(completed, 5) }, () => '<i class="done"></i>').join("")}
        ${Array.from({ length: Math.min(missed, 5) }, () => '<i class="missed"></i>').join("")}
        ${Array.from({ length: Math.min(rest, 5) }, () => '<i class="rest"></i>').join("")}
      </div>
      <small>✓ ${completed} · ! ${missed} · — ${rest}${milestones ? ` · 🏆 ${milestones}` : ""}</small>
    </div>`);
  }
  container.innerHTML = cells.join("");
}

function renderHabitList() {
  const container = document.getElementById("habitList");
  const filter = HABIT_FILTERS.has(document.getElementById("habitFilter").value)
    ? document.getElementById("habitFilter").value
    : "all";
  const today = todayKey();
  const visible = data.habitRpg.habits.filter(habit => {
    const done = habitCompletionsFor(habit).has(today);
    if (filter === "active") return !habit.paused;
    if (filter === "done") return done;
    if (filter === "streak") return habitCurrentStreak(habit) > 0;
    if (filter === "paused") return habit.paused;
    return true;
  });
  if (!visible.length) {
    container.innerHTML = `<div class="empty">${data.habitRpg.habits.length
      ? "За цим фільтром звичок поки немає."
      : "Створи першу звичку. Нагорода з’явиться після семи запланованих днів поспіль."}</div>`;
    return;
  }
  container.innerHTML = visible.map(habit => {
    const done = habitCompletionsFor(habit).has(today);
    const due = habitScheduledOn(habit, today);
    const current = habitCurrentStreak(habit);
    const longest = habitLongestStreak(habit);
    const remainder = current % HABIT_XP_CONFIG.streakMilestoneDays;
    const progress = remainder ? remainder : current ? 0 : 0;
    const nextMilestone = (Math.floor(current / HABIT_XP_CONFIG.streakMilestoneDays) + 1) *
      HABIT_XP_CONFIG.streakMilestoneDays;
    const daysLeft = nextMilestone - current;
    const reminderIsDue = habit.reminderEnabled && !done && due && !habit.paused &&
      new Date().toTimeString().slice(0, 5) >= habit.reminderTime;
    return `<article class="habit-card">
      <div class="habit-card-top">
        <div class="habit-card-title"><span class="habit-icon" aria-hidden="true">${escapeHTML(habit.icon)}</span><div>
          <h3>${escapeHTML(habit.name)}</h3>
          <p>${escapeHTML(habit.description || habit.category)} · ${escapeHTML(habitWeekdaysLabel(habit.weekdays))}</p>
        </div></div>
        <span class="habit-status ${habit.paused ? "paused" : ""}">${habit.paused ? "На паузі" : done ? "Виконано" : due ? "На сьогодні" : "День відпочинку"}</span>
      </div>
      <div class="habit-meta"><span>🔥 Стрік ${current}</span><span>🏆 Найкращий ${longest}</span>
        <span>${daysLeft === 1 ? "Ще 1 день" : `Ще ${daysLeft} дні`} до +${HABIT_XP_CONFIG.streakMilestoneXP} XP</span>
        ${habit.reminderEnabled ? `<span>${reminderIsDue ? "⏰ Нагадування на час" : `⏰ ${escapeHTML(habit.reminderTime)}`}</span>` : ""}
      </div>
      <div class="habit-progress-line"><span>До рубежу ${nextMilestone} днів</span><strong>${progress}/7</strong></div>
      <div class="habit-progress-track"><span style="width:${progress / HABIT_XP_CONFIG.streakMilestoneDays * 100}%"></span></div>
      <div class="habit-card-actions">
        ${due && !habit.paused && !done
          ? `<button type="button" class="habit-complete" data-habit-action="complete" data-habit-id="${escapeHTML(habit.id)}">Виконано сьогодні</button>`
          : ""}
        <button type="button" data-habit-action="pause" data-habit-id="${escapeHTML(habit.id)}">${habit.paused ? "Відновити" : "Пауза"}</button>
        <button type="button" data-habit-action="edit" data-habit-id="${escapeHTML(habit.id)}">Змінити</button>
        <button type="button" class="habit-delete" data-habit-action="delete" data-habit-id="${escapeHTML(habit.id)}">Видалити</button>
      </div>
    </article>`;
  }).join("");
}

function renderHabitChallenges() {
  const select = document.getElementById("challengeHabit");
  const selected = select.value;
  const active = data.habitRpg.habits.filter(habit => !habit.paused);
  select.innerHTML = active.map(habit =>
    `<option value="${escapeHTML(habit.id)}">${escapeHTML(habit.icon)} ${escapeHTML(habit.name)}</option>`
  ).join("");
  select.disabled = !active.length;
  if (active.some(habit => habit.id === selected)) select.value = selected;
  const list = document.getElementById("habitChallengeList");
  if (!data.habitRpg.challenges.length) {
    list.innerHTML = `<div class="empty">Ще немає активних челенджів.</div>`;
    return;
  }
  list.innerHTML = [...data.habitRpg.challenges].reverse().map(challenge => {
    const habit = data.habitRpg.habits.find(item => item.id === challenge.habitId);
    const title = habit?.name || "Видалена звичка";
    const progress = habit && !challenge.completedDate
      ? Math.min(challenge.targetDays, habitCurrentStreak(habit, challenge.startedDate))
      : challenge.completedDate ? challenge.targetDays : 0;
    const percent = progress / challenge.targetDays * 100;
    const status = challenge.completedDate
      ? `Виконано ${habitDateLabel(challenge.completedDate)} · ${challenge.xpAwarded ? `+${challenge.xpAwarded} XP` : "без повторної нагороди за той самий рубіж"}`
      : `Залишилось ${Math.max(0, challenge.targetDays - progress)} запланованих днів · ціль ${challenge.targetDays}`;
    return `<article class="habit-challenge-item"><div>
        <strong>${escapeHTML(title)} · ${challenge.targetDays} днів</strong>
        <small>${escapeHTML(status)}</small>
        <div class="habit-progress-track"><span style="width:${percent}%"></span></div>
      </div><span class="habit-stats-rate">${Math.round(percent)}%</span></article>`;
  }).join("");
}

function renderHabitStats() {
  const selected = document.getElementById("habitStatsPeriod").value;
  const start = habitPeriodStart(selected);
  const end = todayKey();
  const stats = data.habitRpg.habits.map(habit => ({
    habit,
    ...habitScheduledStats(habit, start < habit.createdDate ? habit.createdDate : start, end),
    current: habitCurrentStreak(habit),
    longest: habitLongestStreak(habit)
  }));
  const scheduled = stats.reduce((sum, item) => sum + item.scheduled, 0);
  const completed = stats.reduce((sum, item) => sum + item.completed, 0);
  const rate = scheduled ? Math.round(completed / scheduled * 100) : 0;
  const finishedChallenges = data.habitRpg.challenges.filter(item => item.completedDate).length;
  const challengeRate = data.habitRpg.challenges.length
    ? Math.round(finishedChallenges / data.habitRpg.challenges.length * 100)
    : 0;
  const periodSummary = [
    ["Виконано запланованих днів", `${completed}/${scheduled}`],
    ["Рівень послідовності", `${rate}%`],
    ["Найкращий стрік", `${Math.max(0, ...stats.map(item => item.longest))} дн.`],
    ["Челенджі виконано", `${finishedChallenges}/${data.habitRpg.challenges.length} · ${challengeRate}%`]
  ];
  document.getElementById("habitStatsSummary").innerHTML = periodSummary.map(([label, value]) =>
    `<div class="habit-summary-card"><span>${label}</span><strong>${value}</strong></div>`
  ).join("");
  const best = [...stats].filter(item => item.scheduled).sort((a, b) => b.rate - a.rate)[0];
  const needsAttention = [...stats].filter(item => !item.habit.paused && item.scheduled)
    .sort((a, b) => a.rate - b.rate)[0];
  const rows = stats.map(item => {
    const detail = `${item.completed}/${item.scheduled} запланованих днів · стрік ${item.current} · рекорд ${item.longest}`;
    return `<div class="habit-stats-row"><div><strong>${escapeHTML(item.habit.icon)} ${escapeHTML(item.habit.name)}</strong><small>${escapeHTML(detail)}${item === best ? " · найкращий результат" : ""}${item === needsAttention ? " · варто повернутися" : ""}</small></div><span class="habit-stats-rate">${item.scheduled ? Math.round(item.rate) : 0}%</span></div>`;
  });
  document.getElementById("habitStatsByHabit").innerHTML = rows.length
    ? rows.join("")
    : `<div class="empty">Створи звичку — і тут з’явиться статистика.</div>`;
}

function xpPeriodTotal(startDate) {
  return data.xpTransactions.reduce((sum, item) => {
    if (item.type !== "earned" || item.amount <= 0) return sum;
    const key = dateKeyFor(item.date);
    return key && key >= startDate && key <= todayKey() ? sum + item.amount : sum;
  }, 0);
}

function xpSourceLabel(source) {
  const labels = {
    body: "Body RPG",
    challenge: "Челендж",
    correction: "Корекція",
    daily: "Щоденні звички",
    finance: "Фінанси",
    general: "Загальна нагорода",
    habit: "Звичка",
    income: "Дохід",
    migration: "Перенесення",
    quest: "Квест",
    shop: "Крамниця"
  };
  return labels[source] || source;
}

function renderXPLedger() {
  const weekStart = localDateKey(shiftDate(dateFromKey(todayKey()), -6));
  const monthStart = `${todayKey().slice(0, 7)}-01`;
  const totalSpent = data.xpTransactions
    .filter(item => item.type === "spent" && item.amount < 0)
    .reduce((sum, item) => sum + Math.abs(item.amount), 0);
  const values = [
    ["Зароблено за весь час", `${lifetimeXP()} XP`],
    ["Витрачено за журналом", `${totalSpent} XP`],
    ["Доступно зараз", `${data.balance} XP`],
    ["За останні 7 днів", `+${xpPeriodTotal(weekStart)} XP`],
    ["За цей місяць", `+${xpPeriodTotal(monthStart)} XP`]
  ];
  document.getElementById("xpLedgerSummary").innerHTML = values.map(([label, value]) =>
    `<div class="xp-ledger-value"><span>${label}</span><strong>${value}</strong></div>`
  ).join("");
  const recent = [...data.xpTransactions].reverse().slice(0, 30);
  document.getElementById("xpLedgerList").innerHTML = recent.length
    ? recent.map(item => `<div class="xp-ledger-row"><div>
        <strong>${escapeHTML(item.description)}</strong>
        <small>${item.date ? escapeHTML(new Date(item.date).toLocaleString("uk-UA")) : "До запуску журналу"} · ${escapeHTML(xpSourceLabel(item.source))}</small>
      </div><strong class="${item.amount < 0 ? "spent" : item.type === "earned" ? "earned" : ""}">${item.amount > 0 ? "+" : ""}${item.amount} XP</strong></div>`).join("")
    : `<div class="empty">Журнал заповнюватиметься з новими нагородами та покупками.</div>`;

  const migration = data.xpWalletMigration;
  const notice = migration.unreconciledBodyXP
    ? `До спільного гаманця перенесено ${migration.migratedBodyXP} XP зі збереженої історії BODY RPG. Ще ${migration.unreconciledBodyXP} старих Body XP не мають окремих записів у журналі, тому їх не переносили, щоб не вигадувати суму. Історичне перенесення не змінило наявний рівень.`
    : migration.migratedBodyXP
      ? `Одноразово перенесено ${migration.migratedBodyXP} підтверджених XP BODY RPG до спільного балансу. Наявний рівень залишився без змін; нові Body-нагороди рахуються у спільний XP.`
      : "Сімейний XP залишився окремим. Body XP після цього оновлення надходить у спільний гаманець.";
  document.getElementById("xpMigrationNotice").textContent = notice;
}

function renderHabitCoach() {
  if (!document.getElementById("habitSummaryCards")) return;
  const habits = data.habitRpg.habits;
  const today = todayKey();
  const scheduledToday = habits.filter(habit => habitScheduledOn(habit, today));
  const completedToday = scheduledToday.filter(habit => habitCompletionsFor(habit).has(today)).length;
  const remaining = scheduledToday.length - completedToday;
  const percent = scheduledToday.length ? Math.round(completedToday / scheduledToday.length * 100) : 0;
  const activeStreaks = habits.filter(habit => !habit.paused && habitCurrentStreak(habit) > 0).length;
  const best = Math.max(0, ...habits.map(habitLongestStreak));
  const habitXP = data.xpTransactions.filter(item =>
    ["habit", "challenge"].includes(item.source) && item.type === "earned"
  )
    .reduce((sum, item) => sum + item.amount, 0);
  const summary = [
    ["Сьогодні виконано", `${completedToday}/${scheduledToday.length}`],
    ["Залишилося сьогодні", remaining],
    ["Активні стріки", activeStreaks],
    ["Особистий рекорд", `${best} дн.`],
    ["7-денні рубежі", data.habitRpg.milestoneClaims.length],
    ["XP зі звичок", `${habitXP} XP`]
  ];
  document.getElementById("habitTodaySummary").textContent = scheduledToday.length
    ? `Виконано ${completedToday} із ${scheduledToday.length} на сьогодні`
    : habits.length ? "Сьогодні за графіком — відпочинок" : "Почни з одного кроку";
  document.getElementById("habitTodayPercent").textContent = `${percent}%`;
  document.getElementById("habitTodayBar").style.width = `${percent}%`;
  document.getElementById("habitSummaryCards").innerHTML = summary.map(([label, value]) =>
    `<div class="habit-summary-card"><span>${label}</span><strong>${value}</strong></div>`
  ).join("");
  const encouragingHabit = habits.find(habit => !habit.paused && habitScheduledOn(habit, today) &&
    !habitCompletionsFor(habit).has(today));
  const encouragement = best >= 7
    ? `Твій найкращий результат — ${best} днів. Маленькі кроки знову приведуть до нього.`
    : remaining === 0 && scheduledToday.length
      ? "Усі звички на сьогодні виконано. Чудова робота!"
      : encouragingHabit && habitCurrentStreak(encouragingHabit) >= 5
        ? `Ще ${7 - (habitCurrentStreak(encouragingHabit) % 7 || 0)} дні до першої нагороди за «${encouragingHabit.name}».`
        : "Пропуск не перекреслює прогрес. Повертайся у своєму темпі.";
  document.getElementById("habitEncouragement").textContent = encouragement;
  renderHabitCalendar();
  renderHabitList();
  renderHabitChallenges();
  renderHabitStats();
  renderXPLedger();
}

// ---------- РІВНІ ТА НАГОРОДИ ----------

function renderMilestones() {
  const level = levelInfo().level;
  const milestones = [
    { level: 10, name: "Перший рубіж", reward: "Особлива винагорода на власний вибір" },
    { level: 30, name: "🎮 PlayStation", reward: "Нагорода за 30 рівень" },
    { level: 60, name: "👕 Оновлення гардероба", reward: "Нагорода за 60 рівень" },
    { level: 100, name: "🏆 Легенда", reward: "Велика особиста винагорода" }
  ];

  document.getElementById("milestones").innerHTML = milestones.map(item => `
    <div class="milestone ${level >= item.level ? "unlocked" : "locked"}">
      <strong>${level >= item.level ? "🔓" : "🔒"} Рівень ${item.level} — ${item.name}</strong>
      <small>${escapeHTML(item.reward)}</small>
      <small>${level >= item.level ? "Ціль досягнута!" : `Залишилося ${item.level - level} рівнів`}</small>
    </div>
  `).join("");
}

// ---------- НАЛАШТУВАННЯ ----------

document.getElementById("saveTarget").addEventListener("click", () => {
  const target = Number(document.getElementById("incomeTarget").value);

  if (!Number.isFinite(target) || target <= 0) {
    showToast("Вкажи коректну ціль");
    return;
  }

  data.target = target;
  save();
  showToast("Ціль доходу збережено!");
});

document.getElementById("export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `life-rpg-backup-${todayKey()}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("Резервну копію створено!");
});

document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});

document.getElementById("importFile").addEventListener("change", event => {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);

      if (!imported || typeof imported !== "object" || Array.isArray(imported)) {
        throw new Error("Неправильний формат");
      }

      const normalized = { ...defaultData, ...imported };

      ["quests", "done", "debts", "payments", "purchases",
       "customShopItems", "incomes", "expenses", "loans", "expenseCategories"].forEach(key => {
        if (!Array.isArray(normalized[key])) normalized[key] = [];
      });
      normalized.customShopItems = normalizeCustomShopItems(normalized.customShopItems);

      if (!normalized.daily || typeof normalized.daily !== "object") normalized.daily = {};
      normalized.bodyRpg = normalizeBodyRpg(imported.bodyRpg);
      normalized.familyRpg = normalizeFamilyRpg(imported.familyRpg);
      normalized.habitRpg = normalizeHabitRpg(imported.habitRpg);
      normalized.xpTransactions = normalizeXPTransactions(imported.xpTransactions);
      normalized.xpClaims = cleanUniqueStrings(imported.xpClaims);
      normalized.xpWalletMigration = normalizeWalletMigration(imported.xpWalletMigration);
      if (!validWalletNumber(normalized.earned) || !validWalletNumber(normalized.balance)) {
        throw new Error("У резервній копії некоректні значення XP.");
      }
      normalized.earned = Number(normalized.earned);
      normalized.balance = Number(normalized.balance);
      normalized.xpClaims.push(...Object.entries(normalized.daily).flatMap(([date, day]) => [
        ...(day.checkin ? [`daily:${date}:checkin`] : []),
        ...(day.morning ? [`daily:${date}:morning`] : []),
        ...(day.evening ? [`daily:${date}:evening`] : []),
        ...(Number(day.incomeXP) > 0 ? [`daily-income:${date}`] : [])
      ]));
      normalized.xpClaims.push(...normalized.done.filter(item => item && typeof item.id === "string")
        .map(item => `quest:${item.id}`));
      normalized.xpClaims.push(...normalized.bodyRpg.xpHistory.filter(item => typeof item.id === "string")
        .map(item => `body:${item.id}`));
      normalized.xpClaims = [...new Set(normalized.xpClaims)];
      migrateLegacyDailyHabits(normalized, normalized.daily);
      initializeLegacyXPHistory(normalized);
      migrateLegacyBodyXP(normalized);

      normalized.expenseCategories = [
        ...new Set([...DEFAULT_CATEGORIES, ...normalized.expenseCategories])
      ];

      if (normalized.capitalXPLevel === null || normalized.capitalXPLevel === undefined) {
        normalized.capitalXPLevel = Math.max(0, Math.floor(calculateCapital(normalized) / 5000));
      }

      const previousData = data;
      const previousLoadError = storageLoadError;
      data = normalized;
      storageLoadError = null;
      if (!save()) {
        data = previousData;
        storageLoadError = previousLoadError || "Імпорт не вдалося записати у сховище браузера.";
        return;
      }
      showToast("Дані успішно імпортовано!");
    } catch (error) {
      console.error("Помилка імпорту резервної копії:", error);
      showToast(error.message || "Не вдалося імпортувати файл");
    }

    event.target.value = "";
  };

  reader.readAsText(file);
});

document.getElementById("reset").addEventListener("click", () => {
  if (!confirm("Точно скинути весь прогрес? Цю дію не можна скасувати. Спочатку переконайся, що маєш резервну копію.")) return;

  data = {
    ...defaultData,
    quests: [],
    done: [],
    daily: {},
    debts: [],
    payments: [],
    purchases: [],
    customShopItems: [],
    incomes: [],
    expenses: [],
    loans: [],
    expenseCategories: [...DEFAULT_CATEGORIES],
    capitalXPLevel: 0,
    bodyRpg: createDefaultBodyRpg(),
    familyRpg: createDefaultFamilyRpg(),
    habitRpg: createDefaultHabitRpg(),
    xpTransactions: [],
    xpClaims: [],
    xpWalletMigration: {
      bodyHistoryCredited: true,
      migratedBodyXP: 0,
      unreconciledBodyXP: 0,
      legacyLedgerInitialized: true
    }
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  render();
  showToast("Прогрес скинуто");
});

// ---------- СТАТИСТИКА АКТИВНОСТІ ----------

function activityStreak() {
  const activeDays = [...new Set([
    ...Object.keys(data.daily)
    .filter(key => {
      const day = data.daily[key];
      return Number(day.income) > 0 || day.checkin || day.morning || day.evening;
    })
    .sort(),
    ...data.habitRpg.completions.map(item => item.date)
  ])].sort().reverse();

  if (!activeDays.length) return 0;

  const date = new Date();
  const today = todayKey();
  const yesterdayDate = new Date(date);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, "0")}-${String(yesterdayDate.getDate()).padStart(2, "0")}`;

  if (activeDays[0] !== today && activeDays[0] !== yesterday) return 0;

  let streak = 0;
  let expected = new Date(activeDays[0] + "T12:00:00");

  for (const key of activeDays) {
    const current = new Date(key + "T12:00:00");
    if (current.getTime() !== expected.getTime()) break;
    streak++;
    expected.setDate(expected.getDate() - 1);
  }

  return streak;
}

// ---------- СІМЕЙНІ ЗАВДАННЯ, ЦІЛІ ТА XP ----------

const FAMILY_ASSIGNEES = {
  me: "Я",
  partner: "Дівчина",
  together: "Разом"
};
const FAMILY_CATEGORIES = {
  home: "Дім",
  shopping: "Покупки",
  cats: "Киці",
  rest: "Відпочинок",
  health: "Здоров’я",
  other: "Інше"
};
const FAMILY_PRIORITIES = { low: 10, normal: 20, high: 30, epic: 40 };
const FAMILY_ACHIEVEMENTS = [
  { id: "first-task", icon: "🌱", title: "Перший спільний крок", description: "Виконайте першу сімейну справу.", unlock: family => family.completionHistory.length >= 1 },
  { id: "ten-tasks", icon: "🧹", title: "Команда злагоджена", description: "Разом виконано 10 справ.", unlock: family => family.completionHistory.length >= 10 },
  { id: "fifty-tasks", icon: "🏡", title: "Дім, де все вдається", description: "Разом виконано 50 справ.", unlock: family => family.completionHistory.length >= 50 },
  { id: "hundred-tasks", icon: "🏆", title: "Непереможна команда", description: "Разом виконано 100 справ.", unlock: family => family.completionHistory.length >= 100 },
  { id: "first-together", icon: "🤝", title: "Пліч-о-пліч", description: "Виконайте першу спільну задачу.", unlock: family => family.completionHistory.some(item => item.assignee === "together") },
  { id: "week-streak", icon: "📅", title: "Тиждень турботи", description: "Підтримуйте сімейну серію сім днів поспіль.", unlock: family => familyTaskStreak(family) >= 7 },
  { id: "level-five", icon: "✨", title: "Сімейний рівень 5", description: "Накопичте 400 сімейного XP.", unlock: family => Math.floor(family.xp / 100) + 1 >= 5 },
  { id: "level-ten", icon: "🌟", title: "Сімейний рівень 10", description: "Накопичте 900 сімейного XP.", unlock: family => Math.floor(family.xp / 100) + 1 >= 10 },
  { id: "first-goal", icon: "🎯", title: "Спільна мрія", description: "Досягніть першої спільної цілі.", unlock: family => family.goals.some(goal => goal.completedAt) }
];

function familyDateKey(value = new Date()) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function familyTaskStreak(family = data.familyRpg) {
  const days = [...new Set(family.completionHistory
    .map(item => familyDateKey(item.completedAt))
    .filter(Boolean))].sort().reverse();
  if (!days.length) return 0;
  const today = familyDateKey();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (days[0] !== today && days[0] !== familyDateKey(yesterday)) return 0;
  let streak = 0;
  const expected = new Date(`${days[0]}T12:00:00`);
  for (const day of days) {
    if (familyDateKey(expected) !== day) break;
    streak++;
    expected.setDate(expected.getDate() - 1);
  }
  return streak;
}

function familyUnlockAchievements() {
  const family = data.familyRpg;
  const unlocked = new Set(family.unlockedAchievements);
  for (const achievement of FAMILY_ACHIEVEMENTS) {
    if (!unlocked.has(achievement.id) && achievement.unlock(family)) {
      family.unlockedAchievements.push(achievement.id);
      unlocked.add(achievement.id);
    }
  }
}

function familyTaskSignature(task) {
  const normalizedTitle = task.title.trim().toLocaleLowerCase("uk-UA").replace(/\s+/g, " ");
  return `signature:${normalizedTitle}`;
}

function awardFamilyTaskXP(task) {
  const family = data.familyRpg;
  const idClaim = `task:${task.id}`;
  const signatureClaim = familyTaskSignature(task);
  const legacyDayClaim = `same-day:${familyDateKey()}:${task.title.trim().toLocaleLowerCase("uk-UA").replace(/\s+/g, " ")}:${task.assignee}:${task.category}`;
  if (
    family.taskClaims.includes(idClaim) ||
    family.taskClaims.includes(signatureClaim) ||
    family.taskClaims.includes(legacyDayClaim)
  ) return 0;

  const baseXp = FAMILY_PRIORITIES[task.priority] || FAMILY_PRIORITIES.normal;
  const amount = baseXp;
  family.taskClaims.push(idClaim, signatureClaim, legacyDayClaim);

  family.xp += amount;
  family.xpHistory.push({
    id: idClaim,
    amount,
    label: task.title,
    date: task.completedAt || new Date().toISOString()
  });
  return amount;
}

function familyFormatDate(value) {
  if (!value) return "Без терміну";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? "Без терміну"
    : date.toLocaleDateString("uk-UA", { day: "numeric", month: "short" });
}

function familyCompleteTask(task) {
  if (!task || task.completedAt) return;
  task.completedAt = new Date().toISOString();
  const xp = awardFamilyTaskXP(task);
  data.familyRpg.completionHistory.push({
    id: task.id,
    title: task.title,
    assignee: task.assignee,
    category: task.category,
    priority: task.priority,
    completedAt: task.completedAt,
    xp
  });
  familyUnlockAchievements();
  save();
  showToast(xp
    ? `Справу виконано! +${xp} сімейного XP`
    : "Справу виконано! XP за завдання з такою самою назвою вже було нараховано.");
}

function familyEditTask(task) {
  document.getElementById("familyTaskId").value = task.id;
  document.getElementById("familyTaskTitle").value = task.title;
  document.getElementById("familyTaskDescription").value = task.description;
  document.getElementById("familyTaskAssignee").value = task.assignee;
  document.getElementById("familyTaskCategory").value = task.category;
  document.getElementById("familyTaskPriority").value = task.priority;
  document.getElementById("familyTaskDueDate").value = task.dueDate;
  document.getElementById("familyTaskFormHeading").textContent = task.completedAt
    ? "Змінити виконану справу"
    : "Редагувати сімейну справу";
  document.getElementById("saveFamilyTask").textContent = "Зберегти зміни";
  document.getElementById("cancelFamilyTaskEdit").classList.remove("hidden");
  document.getElementById("familyTaskTitle").focus();
  document.getElementById("familyTaskForm").scrollIntoView({ behavior: "smooth", block: "center" });
}

function familyResetTaskForm() {
  document.getElementById("familyTaskForm").reset();
  document.getElementById("familyTaskId").value = "";
  document.getElementById("familyTaskFormHeading").textContent = "Нова сімейна справа";
  document.getElementById("saveFamilyTask").textContent = "Додати справу";
  document.getElementById("cancelFamilyTaskEdit").classList.add("hidden");
}

document.getElementById("familyTaskForm").addEventListener("submit", event => {
  event.preventDefault();
  const id = document.getElementById("familyTaskId").value;
  const fields = {
    title: document.getElementById("familyTaskTitle").value.trim(),
    description: document.getElementById("familyTaskDescription").value.trim(),
    assignee: document.getElementById("familyTaskAssignee").value,
    category: document.getElementById("familyTaskCategory").value,
    priority: document.getElementById("familyTaskPriority").value,
    dueDate: document.getElementById("familyTaskDueDate").value
  };
  if (!fields.title ||
      !Object.prototype.hasOwnProperty.call(FAMILY_ASSIGNEES, fields.assignee) ||
      !Object.prototype.hasOwnProperty.call(FAMILY_CATEGORIES, fields.category) ||
      !Object.prototype.hasOwnProperty.call(FAMILY_PRIORITIES, fields.priority)) {
    showToast("Перевір назву, виконавця, категорію та пріоритет.");
    return;
  }

  if (id) {
    const task = data.familyRpg.tasks.find(item => item.id === id);
    if (!task) {
      showToast("Цю сімейну справу вже видалено.");
      familyResetTaskForm();
      return;
    }
    Object.assign(task, fields);
    familyResetTaskForm();
    save();
    showToast("Справу оновлено без повторного нарахування XP.");
    return;
  }

  data.familyRpg.tasks.push({
    id: crypto.randomUUID(),
    ...fields,
    createdAt: new Date().toISOString(),
    completedAt: null
  });
  data.familyRpg.lifetimeCreated++;
  familyResetTaskForm();
  save();
  showToast("Сімейну справу додано.");
});

document.getElementById("cancelFamilyTaskEdit").addEventListener("click", familyResetTaskForm);
document.getElementById("familyTaskFilter").addEventListener("change", renderFamilyTasks);
document.getElementById("familyStatsFrom").addEventListener("change", renderFamilyRpg);
document.getElementById("familyStatsTo").addEventListener("change", renderFamilyRpg);
document.getElementById("familyTaskList").addEventListener("click", event => {
  const button = event.target.closest("[data-family-task-action]");
  if (!button) return;
  const task = data.familyRpg.tasks.find(item => item.id === button.dataset.taskId);
  if (!task) return;
  switch (button.dataset.familyTaskAction) {
    case "complete":
      familyCompleteTask(task);
      break;
    case "edit":
      familyEditTask(task);
      break;
    case "delete":
      if (!confirm("Видалити цю сімейну справу? Уже зароблений сімейний XP залишиться.")) return;
      data.familyRpg.tasks = data.familyRpg.tasks.filter(item => item.id !== task.id);
      if (document.getElementById("familyTaskId").value === task.id) familyResetTaskForm();
      save();
      showToast("Справу видалено.");
      break;
  }
});

document.getElementById("familyGoalForm").addEventListener("submit", event => {
  event.preventDefault();
  const title = document.getElementById("familyGoalTitle").value.trim();
  const description = document.getElementById("familyGoalDescription").value.trim();
  const target = Number(document.getElementById("familyGoalTarget").value);
  if (!title || !Number.isInteger(target) || target < 1 || target > 10000) {
    showToast("Вкажи назву цілі та кількість кроків від 1 до 10 000.");
    return;
  }
  data.familyRpg.goals.push({
    id: crypto.randomUUID(),
    title,
    description,
    target,
    progress: 0,
    targetDate: document.getElementById("familyGoalDate").value,
    createdAt: new Date().toISOString(),
    completedAt: null
  });
  event.currentTarget.reset();
  document.getElementById("familyGoalTarget").value = 10;
  save();
  showToast("Спільну ціль створено.");
});

document.getElementById("familyGoalList").addEventListener("click", event => {
  const button = event.target.closest("[data-family-goal-action]");
  if (!button) return;
  const goal = data.familyRpg.goals.find(item => item.id === button.dataset.goalId);
  if (!goal) return;
  if (button.dataset.familyGoalAction === "step" && !goal.completedAt) {
    goal.progress = Math.min(goal.target, goal.progress + 1);
  } else if (button.dataset.familyGoalAction === "complete" && !goal.completedAt) {
    goal.progress = goal.target;
    goal.completedAt = new Date().toISOString();
    familyUnlockAchievements();
  } else if (button.dataset.familyGoalAction === "delete") {
    if (!confirm("Видалити цю сімейну ціль?")) return;
    data.familyRpg.goals = data.familyRpg.goals.filter(item => item.id !== goal.id);
  } else {
    return;
  }
  save();
});

function renderFamilyTasks() {
  const container = document.getElementById("familyTaskList");
  const filter = document.getElementById("familyTaskFilter").value;
  const today = familyDateKey();
  let tasks = [...data.familyRpg.tasks];
  if (filter === "completed") tasks = tasks.filter(task => task.completedAt);
  else if (filter === "overdue") {
    tasks = tasks.filter(task => !task.completedAt && task.dueDate && task.dueDate < today);
  } else if (filter !== "all") tasks = tasks.filter(task => task.assignee === filter && !task.completedAt);
  if (filter === "all" || ["me", "partner", "together", "overdue"].includes(filter)) {
    tasks = tasks.filter(task => !task.completedAt);
  }
  tasks.sort((a, b) => {
    if (Boolean(a.completedAt) !== Boolean(b.completedAt)) return Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt));
    if (!a.dueDate) return b.dueDate ? 1 : 0;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
  container.innerHTML = tasks.length ? tasks.map(task => {
    const overdue = !task.completedAt && task.dueDate && task.dueDate < today;
    return `
      <article class="family-task ${task.completedAt ? "is-complete" : ""} ${overdue ? "is-overdue" : ""}">
        <div class="family-task-main">
          <div class="family-task-title-row"><span class="family-task-priority priority-${task.priority}"></span><h3>${escapeHTML(task.title)}</h3></div>
          ${task.description ? `<p>${escapeHTML(task.description)}</p>` : ""}
          <div class="family-task-meta"><span>${escapeHTML(FAMILY_ASSIGNEES[task.assignee])}</span><span>${escapeHTML(FAMILY_CATEGORIES[task.category])}</span><span class="${overdue ? "overdue-label" : ""}">${task.dueDate ? `${overdue ? "Прострочено · " : "До "}${familyFormatDate(task.dueDate)}` : "Без терміну"}</span>${task.completedAt ? `<span>Виконано ${familyFormatDate(familyDateKey(task.completedAt))}</span>` : ""}</div>
        </div>
        <div class="family-task-actions">
          ${!task.completedAt ? `<button type="button" class="family-complete-button" data-family-task-action="complete" data-task-id="${escapeHTML(task.id)}">Готово</button>` : `<span class="family-done-mark" aria-label="Виконано">✓</span>`}
          <button type="button" class="family-icon-action" data-family-task-action="edit" data-task-id="${escapeHTML(task.id)}" aria-label="Редагувати справу">Змінити</button>
          <button type="button" class="family-icon-action remove" data-family-task-action="delete" data-task-id="${escapeHTML(task.id)}" aria-label="Видалити справу">Видалити</button>
        </div>
      </article>`;
  }).join("") : `<div class="empty">${filter === "overdue" ? "Прострочених справ немає." : filter === "completed" ? "Виконані справи з’являться тут." : "Поки немає сімейних справ для цього фільтра."}</div>`;
}

function renderFamilyGoals() {
  const container = document.getElementById("familyGoalList");
  const goals = [...data.familyRpg.goals].sort((a, b) =>
    Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt))
  );
  container.innerHTML = goals.length ? goals.map(goal => {
    const percent = Math.min(100, Math.round(goal.progress / goal.target * 100));
    return `
      <article class="family-goal ${goal.completedAt ? "is-complete" : ""}">
        <div class="family-goal-heading"><div><h3>${escapeHTML(goal.title)}</h3>${goal.description ? `<p>${escapeHTML(goal.description)}</p>` : ""}</div><span>${goal.completedAt ? "Досягнуто" : `${percent}%`}</span></div>
        ${goal.targetDate ? `<small>Бажана дата: ${familyFormatDate(goal.targetDate)}</small>` : ""}
        <div class="progress-track family-goal-track"><div style="width:${percent}%"></div></div>
        <div class="family-goal-actions"><span>${goal.progress} / ${goal.target} кроків</span><div>${!goal.completedAt ? `<button type="button" data-family-goal-action="step" data-goal-id="${escapeHTML(goal.id)}">＋ Крок</button><button type="button" data-family-goal-action="complete" data-goal-id="${escapeHTML(goal.id)}">Позначити досягнутою</button>` : ""}<button type="button" class="remove" data-family-goal-action="delete" data-goal-id="${escapeHTML(goal.id)}">Видалити</button></div></div>
      </article>`;
  }).join("") : `<div class="empty">Створіть першу ціль, до якої рухатиметеся разом.</div>`;
}

function renderFamilyRpg() {
  const family = data.familyRpg;
  familyUnlockAchievements();
  const level = Math.floor(family.xp / 100) + 1;
  const xpInLevel = family.xp % 100;
  const history = family.completionHistory;
  const today = familyDateKey();
  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  const weekDay = (weekStart.getDay() + 6) % 7;
  weekStart.setDate(weekStart.getDate() - weekDay);
  const weekStartKey = familyDateKey(weekStart);
  const completedToday = history.filter(item => familyDateKey(item.completedAt) === today).length;
  const completedWeek = history.filter(item => familyDateKey(item.completedAt) >= weekStartKey).length;
  const completedMonth = history.filter(item => familyDateKey(item.completedAt).slice(0, 7) === today.slice(0, 7)).length;
  const statsFrom = document.getElementById("familyStatsFrom").value;
  const statsTo = document.getElementById("familyStatsTo").value;
  const validStatsRange = !statsFrom || !statsTo || statsFrom <= statsTo;
  const periodHistory = validStatsRange ? history.filter(item => {
    const date = familyDateKey(item.completedAt);
    return (!statsFrom || date >= statsFrom) && (!statsTo || date <= statsTo);
  }) : [];
  const completedByMe = periodHistory.filter(item => item.assignee === "me").length;
  const completedByPartner = periodHistory.filter(item => item.assignee === "partner").length;
  const completedTogether = periodHistory.filter(item => item.assignee === "together").length;
  const periodXp = family.xpHistory
    .filter(item => {
      const date = familyDateKey(item.date);
      return validStatsRange && (!statsFrom || date >= statsFrom) && (!statsTo || date <= statsTo);
    })
    .reduce((sum, item) => sum + item.amount, 0);
  const completionRate = family.lifetimeCreated
    ? Math.min(100, Math.round(history.length / family.lifetimeCreated * 100))
    : 0;
  const streak = familyTaskStreak();
  const statCards = [
    ["Сьогодні", completedToday, "справ"],
    ["Цього тижня", completedWeek, "справ"],
    ["Цього місяця", completedMonth, "справ"],
    ["За період", periodHistory.length, "виконано"],
    ["Я", completedByMe, "за період"],
    ["Дівчина", completedByPartner, "за період"],
    ["Разом", completedTogether, "за період"],
    ["Сімейний XP", periodXp, "за період"],
    ["Виконання", `${completionRate}%`, `${history.length} із ${family.lifetimeCreated}`],
    ["Серія", streak, streak === 1 ? "день поспіль" : "днів поспіль"]
  ];

  document.getElementById("familyLevel").textContent = level;
  document.getElementById("familyXpTotal").textContent = `${family.xp} XP`;
  document.getElementById("familyXpLabel").textContent = `${xpInLevel} / 100 XP до рівня ${level + 1}`;
  document.getElementById("familyTaskCount").textContent = `${history.length} ${history.length === 1 ? "справу виконано" : "справ виконано"}`;
  document.getElementById("familyXpBar").style.width = `${xpInLevel}%`;
  document.getElementById("familyStatsGrid").innerHTML = statCards.map(([label, value, note]) => `
    <article class="family-stat-card"><span>${escapeHTML(label)}</span><strong>${escapeHTML(value)}</strong><small>${escapeHTML(note)}</small></article>
  `).join("");
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = familyDateKey(date);
    return {
      key,
      label: date.toLocaleDateString("uk-UA", { weekday: "short" }).replace(".", ""),
      count: history.filter(item => familyDateKey(item.completedAt) === key).length
    };
  });
  const maxDayCount = Math.max(1, ...weekDays.map(day => day.count));
  document.getElementById("familyWeekChart").innerHTML = weekDays.map(day => `
    <div class="family-week-day" aria-label="${escapeHTML(day.label)}: ${day.count} справ">
      <strong>${day.count || ""}</strong><i style="height:${Math.max(4, Math.round(day.count / maxDayCount * 58))}px"></i><span>${escapeHTML(day.label)}</span>
    </div>
  `).join("");
  renderFamilyTasks();
  renderFamilyGoals();

  const unlocked = new Set(family.unlockedAchievements);
  document.getElementById("familyAchievements").innerHTML = FAMILY_ACHIEVEMENTS.map(item => {
    const isUnlocked = unlocked.has(item.id);
    return `<article class="family-achievement ${isUnlocked ? "unlocked" : "locked"}"><span aria-hidden="true">${isUnlocked ? item.icon : "🔒"}</span><div><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.description)}</small></div></article>`;
  }).join("");

  const recent = [...history].sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)).slice(0, 20);
  document.getElementById("familyCompletionHistory").innerHTML = recent.length
    ? recent.map(item => `<div class="family-history-row"><div><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(FAMILY_ASSIGNEES[item.assignee] || "Я")} · ${escapeHTML(FAMILY_CATEGORIES[item.category] || "Інше")} · ${new Date(item.completedAt).toLocaleDateString("uk-UA")}</small></div><b>${item.xp ? `+${item.xp} XP` : "Виконано"}</b></div>`).join("")
    : `<div class="empty">Тут з’являтимуться ваші виконані сімейні справи.</div>`;
  window.familyBodyProfile = bodyCharacterProfile;
  if (window.familyScene) window.familyScene.update(bodyCharacterProfile());
}

// ---------- ГОЛОВНИЙ РЕНДЕР ----------

function render() {
  const info = levelInfo();
  const day = todayData();

  document.getElementById("level").textContent = info.level;
  document.getElementById("balance").textContent = data.balance;
  document.getElementById("totalXP").textContent = lifetimeXP();
  document.getElementById("shopTotalXP").textContent = data.earned;
  document.getElementById("shopAvailableXP").textContent = data.balance;
  document.getElementById("completed").textContent = data.done.length;
  document.getElementById("streak").textContent = activityStreak();

  const ranks = [
    { min: 1, name: "Новачок" },
    { min: 5, name: "Учень" },
    { min: 10, name: "Боєць" },
    { min: 20, name: "Ветеран" },
    { min: 30, name: "Еліта" },
    { min: 50, name: "Майстер" },
    { min: 75, name: "Легенда" },
    { min: 100, name: "Міфічний герой" }
  ];

  const rank = ranks.filter(item => info.level >= item.min).pop();
  document.getElementById("rank").textContent = rank ? rank.name : "Новачок";

  document.getElementById("progress").style.width = `${info.percent}%`;
  document.getElementById("progressText").textContent =
    `${info.current} / 100 XP до наступного рівня`;

  const todayDate = document.getElementById("todayDate");
  todayDate.textContent = new Date().toLocaleDateString("uk-UA", {
    weekday: "long", day: "numeric", month: "long"
  });
  todayDate.dateTime = todayKey();

  document.getElementById("income").value = day.income || "";
  document.getElementById("incomeTarget").value = data.target;
  document.getElementById("todayIncomeValue").textContent = money(day.income);
  document.getElementById("homeCapitalValue").textContent = money(calculateCapital());
  const incomeTarget = Number(data.target) || 6000;
  document.getElementById("dailyGoalText").textContent =
    `${money(day.income)} із ${money(incomeTarget)}`;
  document.getElementById("dailyGoalBar").style.width =
    `${Math.min(100, Math.max(0, Number(day.income) || 0) / incomeTarget * 100)}%`;
  const completedToday = data.done.filter(quest =>
    quest.completedAt && dateKeyFor(quest.completedAt) === todayKey()
  ).length;
  const dailyQuestTotal = data.quests.length + completedToday;
  document.getElementById("dailyQuestProgress").textContent =
    `${completedToday} / ${dailyQuestTotal}`;
  document.getElementById("dailyQuestBar").style.width = dailyQuestTotal
    ? `${completedToday / dailyQuestTotal * 100}%`
    : "0%";

  const scheduledHabitsToday = data.habitRpg.habits.filter(habit =>
    !habit.paused && habitScheduledOn(habit, todayKey())
  );
  const completedHabitsToday = scheduledHabitsToday.filter(habit =>
    habitCompletionsFor(habit).has(todayKey())
  ).length;
  document.getElementById("homeHabitSummary").textContent = scheduledHabitsToday.length
    ? `Сьогодні виконано ${completedHabitsToday} із ${scheduledHabitsToday.length} запланованих звичок.`
    : "На сьогодні немає активних звичок за розкладом.";

  updateIncomePreview();

  const active = data.quests.slice(0, 5);
  document.getElementById("todayQuests").innerHTML = active.length
    ? active.map(quest => questHTML(quest)).join("")
    : `<div class="empty">Активних квестів немає. Створи свій перший!</div>`;

  document.getElementById("questList").innerHTML = data.quests.length
    ? data.quests.map(quest => questHTML(quest)).join("")
    : `<div class="empty">Тут з'являться твої активні квести.</div>`;

  document.getElementById("doneList").innerHTML = data.done.length
    ? [...data.done].reverse().slice(0, 30).map(quest => questHTML(quest, true)).join("")
    : `<div class="empty">Виконані квести з'являться тут.</div>`;

  document.getElementById("shopList").innerHTML = allShopItems().map(item => `
    <div class="shop-item">
      <h3>${escapeHTML(item.name)}</h3>
      <p>${escapeHTML(item.description)}</p>
      <div class="cost">${item.price} XP</div>
      <button type="button" data-shop-action="buy" data-item-id="${escapeHTML(item.id)}" ${data.balance < item.price ? "disabled" : ""}>${data.balance < item.price ? "Недостатньо XP" : "Придбати"}</button>
      ${data.customShopItems.some(customItem => customItem.id === item.id)
        ? `<button type="button" class="shop-delete-button" data-shop-action="delete" data-item-id="${escapeHTML(item.id)}">Видалити</button>`
        : ""}
    </div>
  `).join("");

  document.getElementById("purchaseHistory").innerHTML = data.purchases.length
    ? [...data.purchases].reverse().slice(0, 20).map(item => `
        <div class="item">
          <div>
            <div class="item-name">${escapeHTML(item.name)}</div>
            <div class="item-meta">${new Date(item.date).toLocaleDateString("uk-UA")}</div>
          </div>
          <strong class="reward">${item.price} XP</strong>
        </div>
      `).join("")
    : `<div class="empty">Покупок поки немає.</div>`;

  document.getElementById("shopTotalXP").textContent = lifetimeXP();
  document.getElementById("shopAvailableXP").textContent = data.balance;
  const storageWarning = document.getElementById("storageWarning");
  if (storageWarning) {
    storageWarning.textContent = storageLoadError || "";
    storageWarning.classList.toggle("hidden", !storageLoadError);
  }

  renderMilestones();
  renderFinance();
  renderHabitCoach();
  renderBodyRpg();
  renderFamilyRpg();
}

// ---------- ЗАПУСК ----------

render();