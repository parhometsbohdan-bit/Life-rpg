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
  document.querySelectorAll(".tab").forEach(tab => tab.classList.remove("active"));

  const page = document.getElementById(tabName);
  const button = document.querySelector(`.tab[data-tab="${tabName}"]`);

  if (page) page.classList.remove("hidden");
  if (button) button.classList.add("active");

  if (tabName === "finance") renderFinance();
}

document.querySelectorAll(".tab").forEach(button => {
  button.addEventListener("click", () => openTab(button.dataset.tab));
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
  data.quests = data.quests.filter(q => q.id !== id);
  save();
}

function questHTML(quest, completed = false) {
  return `
    <div class="item">
      <div>
        <div class="item-name">${escapeHTML(quest.name)}</div>
        <div class="item-meta">${escapeHTML(quest.category || "Особисте")} · ${escapeHTML(quest.difficulty || "")}</div>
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
  data.done = data.done.filter(q => q.id !== id);
  save();
}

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
        type: "income"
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
    id: item.id,
    deletable: true
  }));

  data.payments.filter(item => item.affectsCapital === true).forEach(item => rows.push({
    date: item.date,
    title: item.debtName,
    detail: "Погашення боргу",
    amount: Number(item.amount),
    type: "payment"
  }));

  rows.sort((a, b) => new Date(b.date) - new Date(a.date));

  const container = document.getElementById("financeHistory");

  if (!rows.length) {
    container.innerHTML = `<div class="empty">Операцій поки немає.</div>`;
    return;
  }

  container.innerHTML = rows.slice(0, 60).map(item => {
    const date = new Date(item.date).toLocaleDateString("uk-UA");
    const sign = item.type === "income" || item.type === "loan" ? "+" : "−";
    const color = item.type === "income" || item.type === "loan" ? "var(--green)" : "var(--red)";

    let deleteButton = "";
    if (item.deletable && item.type === "expense") {
      deleteButton = `<button class="remove" onclick="deleteExpense('${item.id}')">Видалити</button>`;
    }
    if (item.deletable && item.type === "income") {
      deleteButton = `<button class="remove" onclick="deleteIncome('${item.id}')">Видалити</button>`;
    }

    return `
      <div class="item">
        <div>
          <div class="item-name">${escapeHTML(item.title)}</div>
          <div class="item-meta">${escapeHTML(item.detail)} · ${date}</div>
        </div>
        <div class="item-actions">
          <strong style="color:${color};font-size:12px;white-space:nowrap">${sign}${money(item.amount)}</strong>
          ${deleteButton}
        </div>
      </div>
    `;
  }).join("");
}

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

  document.getElementById("todayDate").textContent =
    new Date().toLocaleDateString("uk-UA", {
      weekday: "long", day: "numeric", month: "long"
    });

  document.getElementById("income").value = day.income || "";
  document.getElementById("incomeTarget").value = data.target;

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