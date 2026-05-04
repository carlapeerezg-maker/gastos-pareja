// ── CONFIG ──────────────────────────────────────────────
const PASSWORD = "789619";
const SUPABASE_URL = "https://gwmzznbfccbpeuvvgrpt.supabase.co";
const SUPABASE_KEY = "sb_publishable_7Jcaz6hS79hSRpDQmPYZbw_pAvzrygg";
const DEFAULT_CATS = ["Alimentación","Transporte","Hogar","Ocio","Salud","Ropa","Restaurantes","Viajes","Suscripciones","Otros"];
const MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const CAT_COLORS = {
  "Alimentación":"#bbf7d0","Transporte":"#bae6fd","Hogar":"#fde68a","Ocio":"#e9d5ff",
  "Salud":"#fecaca","Ropa":"#fbcfe8","Restaurantes":"#fed7aa","Viajes":"#a5f3fc",
  "Suscripciones":"#c7d2fe","Otros":"#e2e8f0"
};

// ── STATE ────────────────────────────────────────────────
const now = new Date();
let curYear = now.getFullYear();
let curMonth = now.getMonth();
let data = null;
let editIdx = null;
let pendingDelIdx = null;

// ── AUTH ─────────────────────────────────────────────────
function checkLogin() {
  const val = document.getElementById("pwd-input").value;
  if (val === PASSWORD) {
    sessionStorage.setItem("auth", "1");
    document.getElementById("login-screen").style.display = "none";
    document.getElementById("app").style.display = "block";
    init();
  } else {
    document.getElementById("login-error").style.display = "block";
    document.getElementById("pwd-input").value = "";
  }
}
document.getElementById("pwd-input").addEventListener("keydown", e => { if (e.key === "Enter") checkLogin(); });

function logout() {
  sessionStorage.removeItem("auth");
  location.reload();
}

if (sessionStorage.getItem("auth") === "1") {
  document.getElementById("login-screen").style.display = "none";
  document.getElementById("app").style.display = "block";
  init();
}

// ── SUPABASE API ─────────────────────────────────────────
const headers = {
  "Content-Type": "application/json",
  "apikey": SUPABASE_KEY,
  "Authorization": `Bearer ${SUPABASE_KEY}`
};

async function loadData(y, m) {
  setSyncStatus("Sincronizando...");
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/gastos?year=eq.${y}&month=eq.${m}&select=*`, { headers });
    const rows = await res.json();
    if (rows && rows.length > 0) return rows[0].data;
  } catch(e) { setSyncStatus("Error de conexión"); }

  // Copy config from prev month
  let pm = m - 1, py = y;
  if (pm < 0) { pm = 11; py--; }
  try {
    const res2 = await fetch(`${SUPABASE_URL}/rest/v1/gastos?year=eq.${py}&month=eq.${pm}&select=*`, { headers });
    const rows2 = await res2.json();
    if (rows2 && rows2.length > 0) {
      const prev = rows2[0].data;
      return { incomes: prev.incomes ?? "", savingsGoal: prev.savingsGoal ?? "", categories: prev.categories ?? [...DEFAULT_CATS], expenses: [] };
    }
  } catch(e) {}

  return { incomes: "", savingsGoal: "", categories: [...DEFAULT_CATS], expenses: [] };
}

async function saveData() {
  setSyncStatus("Guardando...");
  try {
    // Check if row exists
    const res = await fetch(`${SUPABASE_URL}/rest/v1/gastos?year=eq.${curYear}&month=eq.${curMonth}&select=id`, { headers });
    const rows = await res.json();
    if (rows && rows.length > 0) {
      await fetch(`${SUPABASE_URL}/rest/v1/gastos?year=eq.${curYear}&month=eq.${curMonth}`, {
        method: "PATCH", headers: { ...headers, "Prefer": "return=minimal" },
        body: JSON.stringify({ data, updated_at: new Date().toISOString() })
      });
    } else {
      await fetch(`${SUPABASE_URL}/rest/v1/gastos`, {
        method: "POST", headers: { ...headers, "Prefer": "return=minimal" },
        body: JSON.stringify({ year: curYear, month: curMonth, data })
      });
    }
    setSyncStatus("Sincronizado ✓");
  } catch(e) { setSyncStatus("Error al guardar"); }
}

function setSyncStatus(msg) {
  document.getElementById("sync-status").textContent = msg;
}

// ── INIT ─────────────────────────────────────────────────
async function init() {
  data = await loadData(curYear, curMonth);
  renderAll();
}

function renderAll() {
  document.getElementById("month-label").textContent = `${MONTHS[curMonth]} ${curYear}`;
  populateCatSelect();
  renderExpenses();
  renderResumen();
  renderCats();
  renderAjustes();
  setSyncStatus("Todo al día ✓");
}

// ── NAVIGATION ───────────────────────────────────────────
async function changeMonth(dir) {
  curMonth += dir;
  if (curMonth > 11) { curMonth = 0; curYear++; }
  if (curMonth < 0) { curMonth = 11; curYear--; }
  cancelEdit();
  data = await loadData(curYear, curMonth);
  renderAll();
}

// ── TABS ─────────────────────────────────────────────────
function setTab(name, btn) {
  ["gastos","resumen","categorias","ajustes"].forEach(t => {
    document.getElementById(`tab-${t}`).style.display = t === name ? "block" : "none";
  });
  document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  if (name === "resumen") renderResumen();
}

// ── FORM ─────────────────────────────────────────────────
function populateCatSelect() {
  const sel = document.getElementById("f-cat");
  const cur = sel.value;
  sel.innerHTML = `<option value="">Seleccionar…</option>` +
    data.categories.map(c => `<option value="${c}"${c===cur?" selected":""}>${c}</option>`).join("");
}

function handleAddOrEdit() {
  const desc = document.getElementById("f-desc").value.trim();
  const amount = parseFloat(document.getElementById("f-amount").value);
  const cat = document.getElementById("f-cat").value;
  if (!desc || isNaN(amount) || amount <= 0 || !cat) { showToast("Rellena todos los campos","err"); return; }
  if (editIdx !== null) {
    data.expenses[editIdx] = { ...data.expenses[editIdx], desc, amount, cat };
    showToast("Gasto actualizado");
    cancelEdit();
  } else {
    data.expenses.push({ id: Date.now(), desc, amount, cat, date: new Date().toLocaleDateString("es-ES") });
    showToast("Gasto añadido");
    document.getElementById("f-desc").value = "";
    document.getElementById("f-amount").value = "";
    document.getElementById("f-cat").value = "";
  }
  saveData();
  renderExpenses();
  renderResumen();
}

function startEdit(i) {
  const e = data.expenses[i];
  editIdx = i;
  document.getElementById("f-desc").value = e.desc;
  document.getElementById("f-amount").value = e.amount;
  populateCatSelect();
  document.getElementById("f-cat").value = e.cat;
  document.getElementById("form-title").textContent = "✏️ Editar gasto";
  document.getElementById("form-btn").textContent = "Guardar cambios";
  document.getElementById("cancel-btn").style.display = "inline-block";
  document.getElementById("tab-gastos").scrollIntoView({ behavior:"smooth" });
  setTab("gastos", document.querySelectorAll(".tab")[0]);
}

function cancelEdit() {
  editIdx = null;
  document.getElementById("f-desc").value = "";
  document.getElementById("f-amount").value = "";
  document.getElementById("f-cat").value = "";
  document.getElementById("form-title").textContent = "➕ Añadir gasto";
  document.getElementById("form-btn").textContent = "Añadir gasto";
  document.getElementById("cancel-btn").style.display = "none";
}

// ── EXPENSES ─────────────────────────────────────────────
function renderExpenses() {
  const total = data.expenses.reduce((s,e) => s + e.amount, 0);
  document.getElementById("total-exp").textContent = fmt(total);
  const list = document.getElementById("expense-list");
  if (!data.expenses.length) {
    list.innerHTML = `<div class="empty-msg">Sin gastos este mes</div>`;
    return;
  }
  list.innerHTML = [...data.expenses].map((e,i) => i).reverse().map(i => {
    const e = data.expenses[i];
    const color = CAT_COLORS[e.cat] || "#e2e8f0";
    return `
      <div class="exp-item">
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.desc)}</div>
          <div style="display:flex;gap:6px;margin-top:3px;flex-wrap:wrap;align-items:center">
            <span class="badge" style="background:${color}">${esc(e.cat)}</span>
            <span style="font-size:11px;color:#94a3b8">${e.date}</span>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:4px;margin-left:8px">
          <span style="font-weight:700;font-size:14px">${fmt(e.amount)}</span>
          <button class="action-btn" onclick="startEdit(${i})" title="Editar">✏️</button>
          <button class="action-btn" onclick="askDelete(${i})" title="Eliminar">🗑️</button>
        </div>
      </div>`;
  }).join("");
}

// ── DELETE MODAL ─────────────────────────────────────────
function askDelete(i) {
  pendingDelIdx = i;
  const e = data.expenses[i];
  document.getElementById("modal-text").textContent = "¿Eliminar este gasto?";
  document.getElementById("modal-sub").textContent = `${e.desc} — ${fmt(e.amount)}`;
  document.getElementById("modal-confirm").onclick = confirmDelete;
  document.getElementById("modal").style.display = "flex";
}
function confirmDelete() {
  data.expenses.splice(pendingDelIdx, 1);
  saveData(); renderExpenses(); renderResumen();
  showToast("Gasto eliminado");
  closeModal();
}
function closeModal() {
  document.getElementById("modal").style.display = "none";
  pendingDelIdx = null;
}

// ── RESUMEN ───────────────────────────────────────────────
function renderResumen() {
  const total = data.expenses.reduce((s,e) => s + e.amount, 0);
  const income = Number(data.incomes) || 0;
  const goal = Number(data.savingsGoal) || 0;
  const saved = income - total;

  document.getElementById("r-income").textContent = income ? fmt(income) : "—";
  document.getElementById("r-expenses").textContent = fmt(total);
  const savEl = document.getElementById("r-savings");
  savEl.textContent = income ? fmt(saved) : "—";
  savEl.style.color = saved >= 0 ? "#22c55e" : "#ef4444";

  const goalCard = document.getElementById("goal-card");
  if (goal > 0) {
    goalCard.style.display = "block";
    document.getElementById("r-goal").textContent = fmt(goal);
    const pct = Math.min(100, Math.max(0, (saved / goal) * 100));
    const color = saved >= goal ? "#22c55e" : saved >= 0 ? "#f59e0b" : "#ef4444";
    document.getElementById("progress-bar").style.width = pct + "%";
    document.getElementById("progress-bar").style.background = color;
    document.getElementById("progress-label").textContent = income ? `${Math.round(pct)}% conseguido` : "Introduce ingresos en Ajustes";
    document.getElementById("progress-label").style.color = color;
  } else {
    goalCard.style.display = "none";
  }

  // Cat summary
  const cats = data.categories.map(c => ({
    cat: c,
    total: data.expenses.filter(e => e.cat === c).reduce((s,e) => s+e.amount, 0)
  })).filter(x => x.total > 0).sort((a,b) => b.total - a.total);

  const catCard = document.getElementById("cat-summary-card");
  const catList = document.getElementById("cat-summary-list");
  if (cats.length) {
    catCard.style.display = "block";
    catList.innerHTML = cats.map(({cat,total}) => {
      const color = CAT_COLORS[cat] || "#e2e8f0";
      return `<div class="cat-row">
        <span class="badge" style="background:${color}">${esc(cat)}</span>
        <span style="font-weight:600;font-size:14px">${fmt(total)}</span>
      </div>`;
    }).join("");
  } else {
    catCard.style.display = "none";
  }
}

// ── CATEGORIES ────────────────────────────────────────────
function renderCats() {
  const list = document.getElementById("cat-list");
  list.innerHTML = data.categories.map(c => {
    const color = CAT_COLORS[c] || "#e2e8f0";
    return `<div class="cat-row">
      <span class="badge" style="background:${color}">${esc(c)}</span>
      <button class="action-btn" onclick="delCat('${esc(c)}')" title="Eliminar">🗑️</button>
    </div>`;
  }).join("");
}

function showCatInput() {
  document.getElementById("cat-add-wrap").style.display = "none";
  document.getElementById("cat-input-wrap").style.display = "block";
  document.getElementById("new-cat-input").focus();
}

function addCat() {
  const val = document.getElementById("new-cat-input").value.trim();
  if (!val) return;
  if (data.categories.includes(val)) { showToast("Ya existe","err"); return; }
  data.categories.push(val);
  saveData();
  document.getElementById("new-cat-input").value = "";
  document.getElementById("cat-input-wrap").style.display = "none";
  document.getElementById("cat-add-wrap").style.display = "block";
  renderCats();
  populateCatSelect();
  showToast("Categoría añadida");
}

document.getElementById("new-cat-input")?.addEventListener("keydown", e => { if (e.key === "Enter") addCat(); });

function delCat(c) {
  if (data.expenses.some(e => e.cat === c)) { showToast("Categoría en uso","err"); return; }
  data.categories = data.categories.filter(x => x !== c);
  saveData(); renderCats(); populateCatSelect();
  showToast("Categoría eliminada");
}

// ── AJUSTES ───────────────────────────────────────────────
function renderAjustes() {
  document.getElementById("a-income").value = data.incomes ?? "";
  document.getElementById("a-goal").value = data.savingsGoal ?? "";
}

function saveSettings() {
  data.incomes = document.getElementById("a-income").value;
  data.savingsGoal = document.getElementById("a-goal").value;
  saveData();
  renderResumen();
}

// ── PDF / TXT EXPORT ──────────────────────────────────────
function generatePDF() {
  const total = data.expenses.reduce((s,e) => s + e.amount, 0);
  const income = Number(data.incomes) || 0;
  const goal = Number(data.savingsGoal) || 0;
  const saved = income - total;
  const cats = data.categories.map(c => ({
    cat: c,
    total: data.expenses.filter(e => e.cat === c).reduce((s,e) => s+e.amount, 0)
  })).filter(x => x.total > 0).sort((a,b) => b.total - a.total);

  const pad = (s, n) => String(s).padEnd(n);
  const padL = (s, n) => String(s).padStart(n);
  const sep = "═".repeat(48);
  const sep2 = "─".repeat(48);

  const lines = [
    sep,
    `  RESUMEN DE GASTOS — ${MONTHS[curMonth].toUpperCase()} ${curYear}`,
    sep,
    "",
    income ? `  Ingresos:           ${padL(fmt(income), 12)}` : "",
    `  Gastos totales:     ${padL(fmt(total), 12)}`,
    income ? `  Ahorro real:        ${padL(fmt(saved), 12)}` : "",
    goal ? `  Objetivo ahorro:    ${padL(fmt(goal), 12)}` : "",
    "",
    sep2,
    "  GASTOS POR CATEGORÍA",
    sep2,
    ...cats.map(({cat,total}) => `  ${pad(cat,22)}  ${padL(fmt(total),10)}`),
    cats.length ? "" : "  Sin gastos registrados.",
    "",
    sep2,
    "  DETALLE DE GASTOS",
    sep2,
    ...(data.expenses.length
      ? [...data.expenses].reverse().map(e =>
          `  ${e.date}  ${pad(e.desc.substring(0,18),18)}  ${pad(e.cat.substring(0,14),14)}  ${padL(fmt(e.amount),9)}`)
      : ["  Sin gastos registrados."]),
    "",
    sep,
    `  Generado el ${new Date().toLocaleDateString("es-ES")}`,
    sep,
  ].filter(l => l !== undefined);

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `gastos_${MONTHS[curMonth]}_${curYear}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Resumen descargado ✓");
}

// ── UTILS ─────────────────────────────────────────────────
function fmt(n) { return `${Number(n).toFixed(2)} €`; }
function esc(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

let toastTimer;
function showToast(msg, type = "ok") {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = `toast ${type}`;
  t.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.display = "none"; }, 2500);
}
