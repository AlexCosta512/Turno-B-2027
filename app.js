"use strict";

const SHIFT_LABELS = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
  folga: "Folga",
  ferias: "Férias",
  reforco: "Reforço"
};
const SHIFT_ORDER = ["manha", "tarde", "noite", "folga", "ferias", "reforco"];
const MONTH_NAMES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
];
const APP_BASE = new URL("./", window.location.href);

let schedule = null;
let currentMonth = 0;
let installPrompt = null;

const elements = {
  calendarView: document.getElementById("calendar-view"),
  summaryView: document.getElementById("summary-view"),
  monthTitle: document.getElementById("month-title"),
  calendarGrid: document.getElementById("calendar-grid"),
  monthTab: document.getElementById("month-tab"),
  summaryTab: document.getElementById("summary-tab"),
  previousMonth: document.getElementById("previous-month"),
  nextMonth: document.getElementById("next-month"),
  loadStatus: document.getElementById("load-status"),
  summaryCards: document.getElementById("summary-cards"),
  holidayCount: document.getElementById("holiday-count"),
  dayDialog: document.getElementById("day-dialog"),
  dialogDate: document.getElementById("dialog-date"),
  dialogShift: document.getElementById("dialog-shift"),
  dialogHoliday: document.getElementById("dialog-holiday"),
  installDialog: document.getElementById("install-dialog"),
  installButton: document.getElementById("install-button"),
  installHelp: document.getElementById("install-help")
};

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function entryFor(date) {
  return schedule.byDate.get(localDateKey(date)) || null;
}

function renderCalendar() {
  if (!schedule) return;
  const firstDay = new Date(2027, currentMonth, 1);
  const start = new Date(2027, currentMonth, 1 - firstDay.getDay());
  elements.monthTitle.textContent = MONTH_NAMES[currentMonth].toLocaleUpperCase("pt-PT") + " 2027";
  elements.calendarGrid.replaceChildren();

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const entry = entryFor(date);
    const outside = date.getMonth() !== currentMonth;
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "day-cell";
    cell.setAttribute("role", "gridcell");
    cell.setAttribute("aria-label", accessibleDayLabel(date, entry));
    if (outside) cell.classList.add("outside");
    if (entry) cell.classList.add("shift-" + entry.shift);
    if (isToday(date)) cell.classList.add("today");

    const number = document.createElement("span");
    number.className = "day-number";
    number.textContent = String(date.getDate());
    cell.append(number);

    if (entry) {
      const shift = document.createElement("span");
      shift.className = "shift-label";
      shift.textContent = SHIFT_LABELS[entry.shift] || entry.shift;
      cell.append(shift);
      if (entry.holiday) {
        cell.classList.add("has-holiday");
        const holiday = document.createElement("span");
        holiday.className = "holiday-band";
        holiday.textContent = "Feriado";
        cell.append(holiday);
      }
      cell.addEventListener("click", () => showDayDetails(date, entry));
    } else {
      cell.disabled = true;
      cell.setAttribute("aria-label", date.toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" }));
    }
    elements.calendarGrid.append(cell);
  }
}

function accessibleDayLabel(date, entry) {
  const parts = [date.toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" })];
  if (entry) parts.push(SHIFT_LABELS[entry.shift] || entry.shift);
  if (entry && entry.holiday) parts.push("Feriado");
  return parts.join(", ");
}

function isToday(date) {
  const today = new Date();
  return date.getFullYear() === today.getFullYear()
    && date.getMonth() === today.getMonth()
    && date.getDate() === today.getDate();
}

function showDayDetails(date, entry) {
  elements.dialogDate.textContent = date.toLocaleDateString("pt-PT", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });
  elements.dialogShift.textContent = SHIFT_LABELS[entry.shift] || entry.shift;
  elements.dialogHoliday.hidden = !entry.holiday;
  elements.dayDialog.showModal();
}

function renderSummary() {
  if (!schedule) return;
  const totals = Object.fromEntries(SHIFT_ORDER.map((shift) => [shift, 0]));
  let holidays = 0;
  for (const entry of schedule.entries) {
    if (Object.hasOwn(totals, entry.shift)) totals[entry.shift] += 1;
    if (entry.holiday) holidays += 1;
  }
  elements.summaryCards.replaceChildren();
  for (const shift of SHIFT_ORDER) {
    const card = document.createElement("div");
    card.className = "summary-card";
    const swatch = document.createElement("i");
    swatch.className = "swatch " + shiftClass(shift);
    swatch.setAttribute("aria-hidden", "true");
    const count = document.createElement("strong");
    count.textContent = String(totals[shift]);
    const label = document.createElement("span");
    label.textContent = SHIFT_LABELS[shift];
    card.append(swatch, count, label);
    elements.summaryCards.append(card);
  }
  elements.holidayCount.textContent = String(holidays);
}

function shiftClass(shift) {
  const names = {
    manha: "morning",
    tarde: "afternoon",
    noite: "night",
    folga: "day-off",
    ferias: "vacation",
    reforco: "reinforcement"
  };
  return names[shift] || "day-off";
}

function setView(view) {
  const isSummary = view === "summary";
  elements.calendarView.hidden = isSummary;
  elements.summaryView.hidden = !isSummary;
  elements.monthTab.classList.toggle("is-active", !isSummary);
  elements.summaryTab.classList.toggle("is-active", isSummary);
  elements.monthTab.setAttribute("aria-pressed", String(!isSummary));
  elements.summaryTab.setAttribute("aria-pressed", String(isSummary));
}

function showInstallHelp() {
  elements.installDialog.showModal();
}

async function installApp() {
  if (!installPrompt) {
    showInstallHelp();
    return;
  }
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
}

async function start() {
  try {
    const response = await fetch(new URL("data/schedule-2027.json", APP_BASE));
    if (!response.ok) throw new Error("Não foi possível carregar o horário.");
    const data = await response.json();
    schedule = {
      entries: data.entries,
      byDate: new Map(data.entries.map((entry) => [entry.date, entry]))
    };
    renderCalendar();
    renderSummary();
  } catch (error) {
    elements.loadStatus.hidden = false;
    elements.loadStatus.textContent = "Não foi possível abrir os dados do calendário. Abre a aplicação através do endereço HTTPS publicado.";
    console.error(error);
  }
}

elements.previousMonth.addEventListener("click", () => {
  currentMonth = (currentMonth + 11) % 12;
  renderCalendar();
});
elements.nextMonth.addEventListener("click", () => {
  currentMonth = (currentMonth + 1) % 12;
  renderCalendar();
});
elements.monthTab.addEventListener("click", () => setView("month"));
elements.summaryTab.addEventListener("click", () => setView("summary"));
elements.installButton.addEventListener("click", installApp);
elements.installHelp.addEventListener("click", showInstallHelp);

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  elements.installButton.setAttribute("aria-label", "Instalar aplicação");
});
window.addEventListener("appinstalled", () => { installPrompt = null; });

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register(new URL("sw.js", APP_BASE), { scope: APP_BASE.pathname }).catch((error) => console.error(error));
}

start();
