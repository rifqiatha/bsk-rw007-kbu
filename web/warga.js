const residents = [];
const expenses = [];
const incomes = [];
let page = 0;
let expensePage = 0;
const pageSize = 24;
const inlinePaymentLimit = 3;
const paymentHistoryPageSize = 10;
let paymentHistory = [];
let paymentHistoryPage = 0;
let financeSummary = { opening_balance: 0, income: 0, expense: 0, balance: 0 };
let financeDetailEntries = [];
let financeDetailPage = 0;
let financeDetailTitle = "Rincian Keuangan BSK";
const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const byId = (id) => document.querySelector(id);

// Halaman Warga memakai skrip sendiri, sehingga status header saat scroll
// perlu diperbarui di sini juga agar perilakunya identik dengan Beranda.
const siteHeader = document.querySelector(".topbar");
if (siteHeader) {
  let headerScrollFrame = 0;
  const updateHeaderScrollState = () => {
    siteHeader.toggleAttribute("data-scrolled", window.scrollY >= 50);
    headerScrollFrame = 0;
  };
  updateHeaderScrollState();
  window.addEventListener("scroll", () => {
    if (!headerScrollFrame) headerScrollFrame = window.requestAnimationFrame(updateHeaderScrollState);
  }, { passive: true });
}

function formatDate(value) {
  const raw = String(value || "").trim();
  if (!raw) return "-";
  const date = new Date(/^\d{4}-\d{2}-\d{2}/.test(raw) ? `${raw.slice(0, 10)}T00:00:00` : raw);
  return Number.isNaN(date.getTime()) ? raw : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function periodLabel(period) {
  const value = String(period || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return "Periode tidak tersedia";
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

function searchable(resident) {
  return [resident.full_name, `RT ${resident.rt}`, `RW ${resident.rw}`].filter(Boolean).join(" ").toLocaleLowerCase("id-ID");
}

function paymentsForPeriod(resident, period) {
  const payments = Array.isArray(resident.payments) ? resident.payments : [];
  return period === "all" ? payments : payments.filter((payment) => payment.period === period);
}

function populateSelect(select, values, label) {
  const selected = select.value || "all";
  select.replaceChildren();
  const all = document.createElement("option"); all.value = "all"; all.textContent = "Semua bulan"; select.append(all);
  values.forEach((value) => { const option = document.createElement("option"); option.value = value; option.textContent = label(value); select.append(option); });
  select.value = values.includes(selected) || selected === "all" ? selected : "all";
}

function populateFilters() {
  const periods = [...new Set(residents.flatMap((resident) => (resident.payments || []).map((payment) => payment.period)).filter(Boolean))].sort().reverse();
  const expenseMonths = [...new Set(expenses.map((expense) => String(expense.entry_date || "").slice(0, 7)).filter((value) => /^\d{4}-\d{2}$/.test(value)))].sort().reverse();
  populateSelect(byId("#contribution-period-filter"), periods, periodLabel);
  populateSelect(byId("#expense-month-filter"), expenseMonths, periodLabel);
}

function appendPaymentRow(list, payment) {
  const item = document.createElement("li");
  const paymentPeriod = document.createElement("strong"); paymentPeriod.textContent = periodLabel(payment.period);
  const date = document.createElement("span"); date.textContent = formatDate(payment.paid_at);
  const amount = document.createElement("b"); amount.textContent = money.format(Number(payment.amount) || 0);
  item.append(paymentPeriod, date, amount); list.append(item);
}

function renderPaymentHistoryDialog() {
  const list = byId("#payment-history-list");
  const pageCount = Math.max(1, Math.ceil(paymentHistory.length / paymentHistoryPageSize));
  paymentHistoryPage = Math.max(0, Math.min(paymentHistoryPage, pageCount - 1));
  list.replaceChildren();
  paymentHistory.slice(paymentHistoryPage * paymentHistoryPageSize, (paymentHistoryPage + 1) * paymentHistoryPageSize).forEach((payment) => appendPaymentRow(list, payment));
  byId("#payment-history-previous").disabled = paymentHistoryPage === 0;
  byId("#payment-history-next").disabled = paymentHistoryPage >= pageCount - 1;
  const numbers = byId("#payment-history-page-numbers");
  numbers.replaceChildren();
  const visiblePages = new Set([0, pageCount - 1, paymentHistoryPage - 1, paymentHistoryPage, paymentHistoryPage + 1]);
  [...visiblePages].filter((value) => value >= 0 && value < pageCount).sort((a, b) => a - b).forEach((value, index, values) => {
    if (index && value - values[index - 1] > 1) { const dots = document.createElement("span"); dots.className = "record-page-ellipsis"; dots.textContent = "…"; numbers.append(dots); }
    const button = document.createElement("button"); button.type = "button"; button.className = "record-page-number"; button.textContent = String(value + 1); button.setAttribute("aria-label", `Halaman ${value + 1}`); button.setAttribute("aria-current", String(value === paymentHistoryPage));
    button.addEventListener("click", () => { paymentHistoryPage = value; renderPaymentHistoryDialog(); }); numbers.append(button);
  });
}

function openPaymentHistory(name, payments) {
  paymentHistory = payments.slice(); paymentHistoryPage = 0;
  byId("#payment-history-title").textContent = `Semua Pembayaran — ${name}`;
  byId("#payment-history-summary").textContent = `${paymentHistory.length} pembayaran terverifikasi · 10 pembayaran per halaman`;
  renderPaymentHistoryDialog();
  const dialog = byId("#payment-history-dialog");
  if (!dialog.open) { try { dialog.showModal(); } catch { dialog.show(); } }
}

function makeFinanceDetailEntry(entry, amount, kind) {
  return { title: entry.title || "Catatan keuangan BSK", category: entry.category || "BSK", entry_date: entry.entry_date || "", amount, kind };
}

function openFinanceDetail(kind) {
  const opening = Number(financeSummary.opening_balance) || 0;
  if (kind === "income") {
    financeDetailTitle = "Rincian Pemasukan BSK";
    financeDetailEntries = incomes.map((entry) => makeFinanceDetailEntry(entry, Number(entry.income) || 0, "Pemasukan"));
  } else if (kind === "expense") {
    financeDetailTitle = "Rincian Pengeluaran BSK";
    financeDetailEntries = expenses.map((entry) => makeFinanceDetailEntry(entry, -(Number(entry.expense) || 0), "Pengeluaran"));
  } else {
    financeDetailTitle = "Rincian Dana BSK";
    financeDetailEntries = [
      { title: "Saldo awal / penyesuaian dana", category: "Saldo awal", entry_date: "", amount: opening, kind: "Saldo awal" },
      ...incomes.map((entry) => makeFinanceDetailEntry(entry, Number(entry.income) || 0, "Pemasukan")),
      ...expenses.map((entry) => makeFinanceDetailEntry(entry, -(Number(entry.expense) || 0), "Pengeluaran")),
    ];
  }
  financeDetailPage = 0;
  byId("#finance-detail-title").textContent = financeDetailTitle;
  const total = kind === "income" ? financeSummary.income : kind === "expense" ? financeSummary.expense : financeSummary.balance;
  byId("#finance-detail-summary").textContent = `${financeDetailEntries.length} catatan · total ${money.format(Number(total) || 0)}`;
  renderFinanceDetailDialog();
  const dialog = byId("#finance-detail-dialog");
  if (!dialog.open) { try { dialog.showModal(); } catch { dialog.show(); } }
}

function renderFinanceDetailDialog() {
  const list = byId("#finance-detail-list");
  const pagination = byId("#finance-detail-pagination");
  const pageCount = Math.max(1, Math.ceil(financeDetailEntries.length / paymentHistoryPageSize));
  financeDetailPage = Math.max(0, Math.min(financeDetailPage, pageCount - 1));
  list.replaceChildren();
  pagination.hidden = financeDetailEntries.length <= paymentHistoryPageSize;
  if (!financeDetailEntries.length) {
    const empty = document.createElement("p"); empty.className = "residents-empty"; empty.textContent = "Belum ada catatan keuangan yang dapat ditampilkan."; list.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  financeDetailEntries.slice(financeDetailPage * paymentHistoryPageSize, (financeDetailPage + 1) * paymentHistoryPageSize).forEach((entry) => {
    const row = document.createElement("article"); row.className = "public-finance-detail-row";
    const copy = document.createElement("div"); const title = document.createElement("strong"); title.textContent = entry.title;
    const meta = document.createElement("small"); meta.textContent = [entry.kind, entry.category, entry.entry_date && formatDate(entry.entry_date)].filter(Boolean).join(" · "); copy.append(title, meta);
    const amount = document.createElement("b"); amount.textContent = `${entry.amount < 0 ? "−" : entry.kind === "Pemasukan" ? "+" : ""}${money.format(Math.abs(entry.amount))}`;
    amount.className = entry.amount < 0 ? "is-expense" : "is-income"; row.append(copy, amount); fragment.append(row);
  });
  list.append(fragment);
  byId("#finance-detail-previous").disabled = financeDetailPage === 0;
  byId("#finance-detail-next").disabled = financeDetailPage >= pageCount - 1;
  const numbers = byId("#finance-detail-page-numbers"); numbers.replaceChildren();
  const visiblePages = new Set([0, pageCount - 1, financeDetailPage - 1, financeDetailPage, financeDetailPage + 1]);
  [...visiblePages].filter((value) => value >= 0 && value < pageCount).sort((a, b) => a - b).forEach((value, index, values) => {
    if (index && value - values[index - 1] > 1) { const dots = document.createElement("span"); dots.className = "record-page-ellipsis"; dots.textContent = "…"; numbers.append(dots); }
    const button = document.createElement("button"); button.type = "button"; button.className = "record-page-number"; button.textContent = String(value + 1); button.setAttribute("aria-label", `Halaman ${value + 1}`); button.setAttribute("aria-current", String(value === financeDetailPage));
    button.addEventListener("click", () => { financeDetailPage = value; renderFinanceDetailDialog(); }); numbers.append(button);
  });
}

function render() {
  const list = byId("#residents-list");
  const empty = byId("#residents-empty");
  const pagination = byId("#residents-pagination");
  const query = byId("#residents-search").value.trim().toLocaleLowerCase("id-ID");
  const period = byId("#contribution-period-filter").value;
  const status = byId("#contribution-status-filter").value;
  const periodResidents = residents.map((resident) => ({ resident, payments: paymentsForPeriod(resident, period) }));
  const paid = periodResidents.filter(({ payments }) => payments.length > 0).length;
  const filtered = periodResidents.filter(({ resident, payments }) => searchable(resident).includes(query) && (status === "all" || (status === "paid" ? payments.length > 0 : payments.length === 0)));
  const periodName = period === "all" ? "seluruh periode" : periodLabel(period);
  byId("#residents-total").textContent = `${filtered.length} dari ${residents.length} warga · ${paid} sudah membayar (${periodName})`;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.max(0, Math.min(page, pageCount - 1));
  list.replaceChildren();
  empty.hidden = filtered.length > 0;
  empty.textContent = query ? "Tidak ada warga yang sesuai dengan pencarian." : "Belum ada warga yang dapat ditampilkan.";
  pagination.hidden = filtered.length <= pageSize;
  byId("#residents-previous").disabled = page === 0;
  byId("#residents-next").disabled = page >= pageCount - 1;
  byId("#residents-page-status").textContent = filtered.length ? `${page + 1} s/d ${pageCount}` : "";
  filtered.slice(page * pageSize, (page + 1) * pageSize).forEach(({ resident, payments: selectedPayments }) => {
    const card = document.createElement("article"); card.className = "public-resident-card";
    const heading = document.createElement("div"); heading.className = "public-resident-heading";
    const identity = document.createElement("div"); identity.className = "public-resident-identity";
    const name = document.createElement("h3"); name.textContent = resident.full_name || "Nama warga belum tersedia";
    const area = document.createElement("p"); area.textContent = [resident.rt && `RT ${String(resident.rt).padStart(3, "0")}`, resident.rw && `RW ${String(resident.rw).padStart(3, "0")}`].filter(Boolean).join(" / ") || "Wilayah belum tersedia";
    identity.append(name, area);
    const summary = document.createElement("div"); summary.className = "public-resident-summary";
    const count = selectedPayments.length;
    const times = document.createElement("strong"); times.textContent = `${count}×`;
    const label = document.createElement("span"); label.textContent = "pembayaran";
    summary.append(times, label); heading.append(identity, summary); card.append(heading);
    if (!count) {
      const status = document.createElement("p"); status.className = "public-resident-status is-empty"; status.textContent = "Belum ada pembayaran terverifikasi."; card.append(status);
    } else {
      const total = selectedPayments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
      const status = document.createElement("p"); status.className = "public-resident-status"; status.textContent = `Total ${money.format(total)} · Terakhir ${formatDate(selectedPayments[0].paid_at)}`;
      const details = document.createElement("details"); details.className = "public-payment-details";
      const heading = document.createElement("summary"); heading.textContent = `Lihat ${Math.min(count, inlinePaymentLimit)} pembayaran terakhir`;
      const paymentList = document.createElement("ul"); paymentList.className = "public-payment-list";
      selectedPayments.slice(0, inlinePaymentLimit).forEach((payment) => appendPaymentRow(paymentList, payment));
      details.append(heading, paymentList);
      if (count > inlinePaymentLimit) {
        const all = document.createElement("button"); all.type = "button"; all.className = "text-button public-payment-all-button"; all.textContent = `Cek Semua Pembayaran (${count})`;
        all.addEventListener("click", () => openPaymentHistory(resident.full_name || "Warga", selectedPayments)); details.append(all);
      }
      card.append(status, details);
    }
    list.append(card);
  });
}

function renderExpenses() {
  const list = byId("#expenses-list");
  const empty = byId("#expenses-empty");
  const pagination = byId("#expenses-pagination");
  const month = byId("#expense-month-filter").value;
  const filtered = expenses.filter((expense) => month === "all" || String(expense.entry_date || "").startsWith(month));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  expensePage = Math.max(0, Math.min(expensePage, pageCount - 1));
  byId("#expenses-total").textContent = `${filtered.length} catatan pengeluaran BSK${month === "all" ? "" : ` · ${periodLabel(month)}`}`;
  list.replaceChildren();
  empty.hidden = filtered.length > 0;
  empty.textContent = month === "all" ? "Belum ada pengeluaran BSK yang dapat ditampilkan." : "Tidak ada pengeluaran BSK pada bulan yang dipilih.";
  pagination.hidden = filtered.length <= pageSize;
  byId("#expenses-previous").disabled = expensePage === 0;
  byId("#expenses-next").disabled = expensePage >= pageCount - 1;
  byId("#expenses-page-status").textContent = filtered.length ? `${expensePage + 1} s/d ${pageCount}` : "";
  filtered.slice(expensePage * pageSize, (expensePage + 1) * pageSize).forEach((expense) => {
    const card = document.createElement("article"); card.className = "public-expense-card";
    const copy = document.createElement("div");
    const title = document.createElement("h3"); title.textContent = expense.title || "Pengeluaran BSK";
    const meta = document.createElement("p"); meta.textContent = [expense.category, formatDate(expense.entry_date)].filter(Boolean).join(" · ");
    const amount = document.createElement("strong"); amount.textContent = `−${money.format(Number(expense.expense) || 0)}`;
    copy.append(title, meta); card.append(copy, amount); list.append(card);
  });
}

function renderPublicFinanceSummary(summary = {}) {
  const value = (name) => Number(summary[name]) || 0;
  financeSummary = { opening_balance: value("opening_balance"), income: value("income"), expense: value("expense"), balance: Number(summary.balance) || 0 };
  byId("#public-finance-balance").textContent = money.format(value("balance"));
  byId("#public-finance-income").textContent = money.format(value("income"));
  byId("#public-finance-expense").textContent = money.format(value("expense"));
}

function selectPanel(name) {
  const contributions = name === "contributions";
  byId("#panel-contributions").hidden = !contributions;
  byId("#panel-expenses").hidden = contributions;
  byId("#tab-contributions").setAttribute("aria-selected", String(contributions));
  byId("#tab-expenses").setAttribute("aria-selected", String(!contributions));
}

async function load() {
  try {
    const [contributionResponse, expenseResponse] = await Promise.all([
      fetch("/api/public/contribution-history", { headers: { Accept: "application/json" } }),
      fetch("/api/public/finance-expenses", { headers: { Accept: "application/json" } }),
    ]);
    if (!contributionResponse.ok || !expenseResponse.ok) throw new Error();
    const contributions = await contributionResponse.json();
    const finance = await expenseResponse.json();
    residents.splice(0, residents.length, ...(Array.isArray(contributions.residents) ? contributions.residents : []));
    expenses.splice(0, expenses.length, ...(Array.isArray(finance.expenses) ? finance.expenses : []));
    incomes.splice(0, incomes.length, ...(Array.isArray(finance.incomes) ? finance.incomes : []));
    populateFilters(); render(); renderPublicFinanceSummary(finance.summary); renderExpenses();
  } catch {
    byId("#residents-total").textContent = "Data belum dapat dimuat"; byId("#residents-empty").textContent = "Riwayat iuran sedang tidak dapat dimuat. Silakan coba lagi."; byId("#residents-empty").hidden = false;
    byId("#expenses-total").textContent = "Data belum dapat dimuat"; byId("#expenses-empty").textContent = "Riwayat pengeluaran sedang tidak dapat dimuat. Silakan coba lagi."; byId("#expenses-empty").hidden = false;
  }
}

function setTheme(theme) { document.documentElement.dataset.mode = theme; localStorage.setItem("kifayah-theme", theme); byId("#theme-icon").textContent = theme === "dark" ? "☾" : "☼"; document.querySelectorAll("[data-theme-choice]").forEach((button) => button.setAttribute("aria-checked", String(button.dataset.themeChoice === theme))); }
const savedTheme = localStorage.getItem("kifayah-theme"); setTheme(savedTheme === "dark" ? "dark" : "light");
byId("#theme-toggle").addEventListener("click", () => { const menu = byId("#theme-menu"); menu.hidden = !menu.hidden; byId("#theme-toggle").setAttribute("aria-expanded", String(!menu.hidden)); });
document.querySelectorAll("[data-theme-choice]").forEach((button) => button.addEventListener("click", () => { setTheme(button.dataset.themeChoice); byId("#theme-menu").hidden = true; byId("#theme-toggle").setAttribute("aria-expanded", "false"); }));
const mobileNavToggle = byId("#mobile-nav-toggle");
const mobileNavMenu = byId("#mobile-nav-menu");
function setMobileNavigationOpen(open) {
  mobileNavMenu.hidden = !open;
  mobileNavToggle.setAttribute("aria-expanded", String(open));
  mobileNavToggle.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
  mobileNavToggle.title = open ? "Tutup menu" : "Buka menu";
}
mobileNavToggle.addEventListener("click", () => {
  const opening = mobileNavMenu.hidden;
  if (opening) { byId("#theme-menu").hidden = true; byId("#theme-toggle").setAttribute("aria-expanded", "false"); }
  setMobileNavigationOpen(opening);
});
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !mobileNavMenu.hidden) { event.preventDefault(); setMobileNavigationOpen(false); } });
document.addEventListener("click", (event) => { if (!mobileNavMenu.hidden && !event.target.closest(".topbar")) setMobileNavigationOpen(false); });
window.matchMedia("(max-width: 650px)").addEventListener("change", (event) => { if (!event.matches) setMobileNavigationOpen(false); });
mobileNavMenu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMobileNavigationOpen(false)));
byId("#residents-search").addEventListener("input", () => { page = 0; render(); });
byId("#contribution-period-filter").addEventListener("change", () => { page = 0; render(); });
byId("#contribution-status-filter").addEventListener("change", () => { page = 0; render(); });
byId("#expense-month-filter").addEventListener("change", () => { expensePage = 0; renderExpenses(); });
byId("#payment-history-close").addEventListener("click", () => byId("#payment-history-dialog").close());
byId("#payment-history-previous").addEventListener("click", () => { paymentHistoryPage = Math.max(0, paymentHistoryPage - 1); renderPaymentHistoryDialog(); });
byId("#payment-history-next").addEventListener("click", () => { paymentHistoryPage += 1; renderPaymentHistoryDialog(); });
byId("#finance-detail-close").addEventListener("click", () => byId("#finance-detail-dialog").close());
byId("#finance-detail-previous").addEventListener("click", () => { financeDetailPage = Math.max(0, financeDetailPage - 1); renderFinanceDetailDialog(); });
byId("#finance-detail-next").addEventListener("click", () => { financeDetailPage += 1; renderFinanceDetailDialog(); });
document.querySelectorAll("[data-finance-detail]").forEach((button) => button.addEventListener("click", () => openFinanceDetail(button.dataset.financeDetail)));
byId("#residents-previous").addEventListener("click", () => { page = Math.max(0, page - 1); render(); });
byId("#residents-next").addEventListener("click", () => { page += 1; render(); });
byId("#expenses-previous").addEventListener("click", () => { expensePage = Math.max(0, expensePage - 1); renderExpenses(); });
byId("#expenses-next").addEventListener("click", () => { expensePage += 1; renderExpenses(); });
byId("#tab-contributions").addEventListener("click", () => selectPanel("contributions"));
byId("#tab-expenses").addEventListener("click", () => selectPanel("expenses"));

const bootstrap = window.__kifayahBrand || {};
byId("#brand-area").textContent = bootstrap.brandArea || "Kota Bambu Utara";
if (bootstrap.siteIconReady) { byId("#brand-mark-text").hidden = true; byId("#brand-logo-group").hidden = false; byId("#brand-icon").src = "/media/site-icon"; if (bootstrap.siteIcon2Ready) { byId("#brand-logo-divider").hidden = false; byId("#brand-icon-secondary").src = "/media/site-icon/2"; } }
load();
