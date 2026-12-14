const STORAGE_KEY = "LIFE_RPG_V1";

const DEFAULT_CATEGORIES = [
  "🍔 Харчування", "🚗 Транспорт", "🏠 Житло", "🛍️ Покупки",
  "💊 Здоров'я", "🎮 Розваги", "📱 Зв'язок", "📦 Інше"
];

const defaultData = {
  earned: 0,
  balance: 0,
  quests: [],
  done: [],
  daily: {},
  debts: [],
  payments: [],
  purchases: [],
  incomes: [],
  expenses: [],
  loans: [],
  expenseCategories: [...DEFAULT_CATEGORIES],
  target: 6000,
  capitalXPLevel: null
};

let data = loadData();

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") return { ...defaultData };

    const merged = { ...defaultData, ...saved };

    ["quests", "done", "debts", "payments", "purchases",
     "incomes", "expenses", "loans", "expenseCategories"].forEach(key => {
      if (!Array.isArray(merged[key])) merged[key] = [];
    });

    if (!merged.daily || typeof merged.daily !== "object") merged.daily = {};

    merged.expenseCategories = [
      ...new Set([...DEFAULT_CATEGORIES, ...merged.expenseCategories])
    ];

    // Старі записи зберігаються. Старі погашення не віднімаємо повторно
    // від капіталу, оскільки вони були внесені до появи обліку капіталу.
    if (merged.capitalXPLevel === null || merged.capitalXPLevel === undefined) {
      merged.capitalXPLevel = Math.max(0, Math.floor(calculateCapital(merged) / 5000));
    }

    return merged;
  } catch (error) {
    console.error("Помилка завантаження даних:", error);
    return { ...defaultData };
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  render();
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

function addXP(amount) {
  amount = Math.max(0, Number(amount) || 0);
  data.earned += amount;
  data.balance += amount;
}

function removeXP(amount) {
  amount = Math.max(0, Number(amount) || 0);
  data.earned = Math.max(0, data.earned - amount);
  data.balance = Math.max(0, data.balance - amount);
}

function spendXP(amount) {
  amount = Math.max(0, Number(amount) || 0);
  if (data.balance < amount) {
    showToast("Недостатньо XP!");
    return false;
  }
  data.balance -= amount;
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
    addXP(reward);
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
  const oldXP = Number(day.incomeXP) || 0;
  const newXP = incomeXPFor(amount);

  if (oldXP > 0) removeXP(oldXP);
  if (newXP > 0) addXP(newXP);

  day.income = amount;
  day.incomeXP = newXP;

  awardCapitalXP();
  save();
  showToast("Денний дохід збережено!");
});

// ---------- ЩОДЕННІ ЗВИЧКИ ----------

["checkin", "morning", "evening"].forEach((habit, index) => {
  const rewards = { checkin: 10, morning: 5, evening: 5 };

  document.getElementById(habit).addEventListener("change", event => {
    const day = todayData();
    const wasChecked = Boolean(day[habit]);
    const isChecked = event.target.checked;

    if (wasChecked === isChecked) return;

    day[habit] = isChecked;

    if (isChecked) addXP(rewards[habit]);
    else removeXP(rewards[habit]);

    save();
  });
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
    created: new Date().toISOString()
  });

  document.getElementById("questName").value = "";
  save();
  showToast("Квест створено!");
});

function completeQuest(id) {
  const index = data.quests.findIndex(q => q.id === id);
  if (index === -1) return;

  const quest = data.quests.splice(index, 1)[0];
  quest.completedAt = new Date().toISOString();
  data.done.push(quest);

  addXP(quest.xp);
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
        <div class="item-meta">${escapeHTML(quest.category || "Особисте")}${difficulty ? ` · ${difficulty}` : ""}</div>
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
    const oldXP = Number(record.incomeXP) || 0;
    const newXP = incomeXPFor(amount);
    if (oldXP > 0) removeXP(oldXP);
    if (newXP > 0) addXP(newXP);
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

function buyItem(id) {
  const item = shopItems.find(product => product.id === id);
  if (!item) return;

  if (!spendXP(item.price)) return;

  data.purchases.push({
    name: item.name,
    price: item.price,
    date: new Date().toISOString()
  });

  save();
  showToast("Покупку додано!");
}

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
       "incomes", "expenses", "loans", "expenseCategories"].forEach(key => {
        if (!Array.isArray(normalized[key])) normalized[key] = [];
      });

      if (!normalized.daily || typeof normalized.daily !== "object") normalized.daily = {};

      normalized.expenseCategories = [
        ...new Set([...DEFAULT_CATEGORIES, ...normalized.expenseCategories])
      ];

      if (normalized.capitalXPLevel === null || normalized.capitalXPLevel === undefined) {
        normalized.capitalXPLevel = Math.max(0, Math.floor(calculateCapital(normalized) / 5000));
      }

      data = normalized;
      save();
      showToast("Дані успішно імпортовано!");
    } catch (error) {
      showToast("Не вдалося імпортувати файл");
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
    incomes: [],
    expenses: [],
    loans: [],
    expenseCategories: [...DEFAULT_CATEGORIES],
    capitalXPLevel: 0
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  render();
  showToast("Прогрес скинуто");
});

// ---------- СТАТИСТИКА АКТИВНОСТІ ----------

function activityStreak() {
  const activeDays = Object.keys(data.daily)
    .filter(key => {
      const day = data.daily[key];
      return Number(day.income) > 0 || day.checkin || day.morning || day.evening;
    })
    .sort()
    .reverse();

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

// ---------- ГОЛОВНИЙ РЕНДЕР ----------

function render() {
  const info = levelInfo();
  const day = todayData();

  document.getElementById("level").textContent = info.level;
  document.getElementById("balance").textContent = data.balance;
  document.getElementById("totalXP").textContent = data.earned;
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

  ["checkin", "morning", "evening"].forEach(habit => {
    document.getElementById(habit).checked = Boolean(day[habit]);
  });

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

  document.getElementById("shopList").innerHTML = shopItems.map(item => `
    <div class="shop-item">
      <h3>${escapeHTML(item.name)}</h3>
      <p>${escapeHTML(item.description)}</p>
      <div class="cost">${item.price} XP</div>
      <button onclick="buyItem('${item.id}')">Придбати</button>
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

  renderMilestones();
  renderFinance();
}

// ---------- ЗАПУСК ----------

render();