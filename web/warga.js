const residents = [];
let page = 0;
const pageSize = 24;
const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const byId = (id) => document.querySelector(id);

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

function render() {
  const list = byId("#residents-list");
  const empty = byId("#residents-empty");
  const pagination = byId("#residents-pagination");
  const query = byId("#residents-search").value.trim().toLocaleLowerCase("id-ID");
  const filtered = residents.filter((resident) => searchable(resident).includes(query));
  const paid = residents.filter((resident) => Number(resident.payment_count) > 0).length;
  byId("#residents-total").textContent = `${residents.length} warga · ${paid} sudah membayar`;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.max(0, Math.min(page, pageCount - 1));
  list.replaceChildren();
  empty.hidden = filtered.length > 0;
  empty.textContent = query ? "Tidak ada warga yang sesuai dengan pencarian." : "Belum ada warga yang dapat ditampilkan.";
  pagination.hidden = filtered.length <= pageSize;
  byId("#residents-previous").disabled = page === 0;
  byId("#residents-next").disabled = page >= pageCount - 1;
  byId("#residents-page-status").textContent = filtered.length ? `Halaman ${page + 1} dari ${pageCount}` : "";
  filtered.slice(page * pageSize, (page + 1) * pageSize).forEach((resident) => {
    const card = document.createElement("article"); card.className = "public-resident-card";
    const heading = document.createElement("div"); heading.className = "public-resident-heading";
    const identity = document.createElement("div"); identity.className = "public-resident-identity";
    const name = document.createElement("h3"); name.textContent = resident.full_name || "Nama warga belum tersedia";
    const area = document.createElement("p"); area.textContent = [resident.rt && `RT ${String(resident.rt).padStart(3, "0")}`, resident.rw && `RW ${String(resident.rw).padStart(3, "0")}`].filter(Boolean).join(" / ") || "Wilayah belum tersedia";
    identity.append(name, area);
    const summary = document.createElement("div"); summary.className = "public-resident-summary";
    const count = Number(resident.payment_count) || 0;
    const times = document.createElement("strong"); times.textContent = `${count}×`;
    const label = document.createElement("span"); label.textContent = "pembayaran";
    summary.append(times, label); heading.append(identity, summary); card.append(heading);
    if (!count) {
      const status = document.createElement("p"); status.className = "public-resident-status is-empty"; status.textContent = "Belum ada pembayaran terverifikasi."; card.append(status);
    } else {
      const status = document.createElement("p"); status.className = "public-resident-status"; status.textContent = `Total ${money.format(Number(resident.total_paid) || 0)} · Terakhir ${formatDate(resident.last_paid_at)}`;
      const details = document.createElement("details"); details.className = "public-payment-details";
      const heading = document.createElement("summary"); heading.textContent = `Lihat ${count} riwayat pembayaran`;
      const payments = document.createElement("ul"); payments.className = "public-payment-list";
      (resident.payments || []).forEach((payment) => { const item = document.createElement("li"); const period = document.createElement("strong"); period.textContent = periodLabel(payment.period); const date = document.createElement("span"); date.textContent = formatDate(payment.paid_at); const amount = document.createElement("b"); amount.textContent = money.format(Number(payment.amount) || 0); item.append(period, date, amount); payments.append(item); });
      details.append(heading, payments); card.append(status, details);
    }
    list.append(card);
  });
}

async function load() {
  try { const response = await fetch("/api/public/contribution-history", { headers: { Accept: "application/json" } }); if (!response.ok) throw new Error(); const payload = await response.json(); residents.splice(0, residents.length, ...(Array.isArray(payload.residents) ? payload.residents : [])); render(); } catch { byId("#residents-total").textContent = "Data belum dapat dimuat"; byId("#residents-empty").textContent = "Riwayat iuran sedang tidak dapat dimuat. Silakan coba lagi."; byId("#residents-empty").hidden = false; }
}

function setTheme(theme) { document.documentElement.dataset.mode = theme; localStorage.setItem("kifayah-theme", theme); byId("#theme-icon").textContent = theme === "dark" ? "☾" : "☼"; document.querySelectorAll("[data-theme-choice]").forEach((button) => button.setAttribute("aria-checked", String(button.dataset.themeChoice === theme))); }
const savedTheme = localStorage.getItem("kifayah-theme"); setTheme(savedTheme === "dark" ? "dark" : "light");
byId("#theme-toggle").addEventListener("click", () => { const menu = byId("#theme-menu"); menu.hidden = !menu.hidden; byId("#theme-toggle").setAttribute("aria-expanded", String(!menu.hidden)); });
document.querySelectorAll("[data-theme-choice]").forEach((button) => button.addEventListener("click", () => { setTheme(button.dataset.themeChoice); byId("#theme-menu").hidden = true; byId("#theme-toggle").setAttribute("aria-expanded", "false"); }));
byId("#residents-search").addEventListener("input", () => { page = 0; render(); });
byId("#residents-previous").addEventListener("click", () => { page = Math.max(0, page - 1); render(); });
byId("#residents-next").addEventListener("click", () => { page += 1; render(); });

const bootstrap = window.__kifayahBrand || {};
byId("#brand-area").textContent = bootstrap.brandArea || "Kota Bambu Utara";
if (bootstrap.siteIconReady) { byId("#brand-mark-text").hidden = true; byId("#brand-logo-group").hidden = false; byId("#brand-icon").src = "/media/site-icon"; if (bootstrap.siteIcon2Ready) { byId("#brand-logo-divider").hidden = false; byId("#brand-icon-secondary").src = "/media/site-icon/2"; } }
load();
