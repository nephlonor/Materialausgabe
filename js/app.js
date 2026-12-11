// State
const state = {
  profile: null,        // { firstName, lastName, idPerson, email, jahreskurs }
  deviceId: null,       // automatisch generierte ID pro Browser
  view: "book",         // home | book | list | edit
  cart: {},             // { materialId: qty }
  plates: [""],         // Platten Zuschnitte (Freitext-Liste)
  mdf: [],              // MDF nach Fläche: [{ t: Stärke mm, l: Länge cm, w: Breite cm }]
  paymentType: "privat",// "privat" | "institut"
  bookings: [],         // alle Buchungen vom Server
  students: [],         // Personenliste (data/students.json)
  searchListing: "",    // Suchstring in Buchungsliste
  searchPerson: "",     // Suchstring in Übersicht pro Person
  ppOpen: false,        // Übersicht pro Person aufgeklappt?
};

const PAYMENT_LABEL = { privat: "Privat", institut: "Institut" };

function platesCardHtml(plates, opts = {}) {
  const idPrefix = opts.idPrefix || "p";
  const hint = opts.hint === undefined ? "Dies ist keine automatische Bestellung, hier nur bestellte Platten verbuchen." : opts.hint;
  return `
    <div class="card plates-card">
      <h2>Platten Zuschnitte</h2>
      ${hint ? `<p class="muted">${esc(hint)}</p>` : ""}
      <div id="${idPrefix}-list">
        ${plates.map((t, i) => plateRowHtml(t, i, idPrefix)).join("")}
      </div>
      ${opts.noAdd ? "" : `<button type="button" class="btn block" data-plate-add="${idPrefix}" style="margin-top:8px">+ Weiteren Zuschnitt</button>`}
    </div>
  `;
}

function plateRowHtml(text, i, idPrefix) {
  return `
    <div class="plate-row" data-plate-row="${idPrefix}-${i}">
      <input type="text" data-plate-input="${idPrefix}-${i}" value="${esc(text)}" placeholder="z.B. Sperrholz 10mm, 100x60 cm" />
      <button type="button" class="plate-del" data-plate-del="${idPrefix}-${i}" title="Entfernen">×</button>
    </div>
  `;
}

function bindPlatesControl(container, store, idPrefix, onChange) {
  const listEl = container.querySelector(`#${idPrefix}-list`);
  const wireRow = () => {
    listEl.querySelectorAll(`[data-plate-input^="${idPrefix}-"]`).forEach(inp => {
      inp.oninput = () => {
        const i = +inp.dataset.plateInput.split("-").pop();
        store.plates[i] = inp.value;
        if (onChange) onChange();
      };
    });
    listEl.querySelectorAll(`[data-plate-del^="${idPrefix}-"]`).forEach(btn => {
      btn.onclick = () => {
        const i = +btn.dataset.plateDel.split("-").pop();
        store.plates.splice(i, 1);
        if (!store.plates.length) store.plates.push("");
        rerender();
      };
    });
  };
  const rerender = () => {
    listEl.innerHTML = store.plates.map((t, i) => plateRowHtml(t, i, idPrefix)).join("");
    wireRow();
    if (onChange) onChange();
  };
  const addBtn = container.querySelector(`[data-plate-add="${idPrefix}"]`);
  if (addBtn) addBtn.onclick = () => { store.plates.push(""); rerender(); };
  wireRow();
}

function platesNonEmpty(plates) {
  return (plates || []).map(p => (p || "").trim()).filter(Boolean);
}

function paymentToggleHtml(current, idPrefix = "pt") {
  return `
    <div class="toggle-group" role="tablist">
      <button type="button" class="${current === "privat" ? "active" : ""}" data-pt="privat" id="${idPrefix}-privat">Privat</button>
      <button type="button" class="${current === "institut" ? "active" : ""}" data-pt="institut" id="${idPrefix}-institut">Institut</button>
    </div>
  `;
}

function applyPaymentTheme(pt) {
  document.body.setAttribute("data-pt", pt === "institut" ? "institut" : "privat");
}

function bindPaymentToggle(container, onChange) {
  container.querySelectorAll(".toggle-group button[data-pt]").forEach(btn => {
    btn.onclick = () => {
      const group = btn.closest(".toggle-group");
      group.querySelectorAll("button[data-pt]").forEach(b => b.classList.toggle("active", b === btn));
      applyPaymentTheme(btn.dataset.pt);
      onChange(btn.dataset.pt);
    };
  });
}

const LS = {
  profile: "ma.profile.v1",
  deviceId: "ma.deviceId.v1",
  installDismissed: "ma.installDismissed.v1",
};

// ================= Install / PWA =================
function isStandalone() {
  return (
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true
  );
}
function isIOS() {
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) ||
    (ua.includes("Mac") && "ontouchend" in document);
}
function isAndroid() {
  return /Android/.test(window.navigator.userAgent);
}

let deferredInstallPrompt = null;

function hideInstallBanner() {
  const el = document.getElementById("install-banner");
  if (el) { el.hidden = true; el.style.display = "none"; el.innerHTML = ""; }
}

function showInstallBanner() {
  if (isStandalone()) { hideInstallBanner(); return; }
  if (localStorage.getItem(LS.installDismissed) === "1") { hideInstallBanner(); return; }
  const el = document.getElementById("install-banner");
  if (!el) return;

  if (deferredInstallPrompt) {
    el.innerHTML = `
      <div class="ib-body">
        <div class="ib-title">App installieren</div>
        <div class="ib-text">Materialausgabe als App auf dem Startbildschirm hinzufügen für schnelleren Zugriff.</div>
        <div class="ib-actions">
          <button id="ib-install" class="btn small primary">Installieren</button>
        </div>
      </div>
      <button class="ib-close" id="ib-close" aria-label="Schliessen">×</button>
    `;
    el.hidden = false;
    el.style.display = "flex";
    document.getElementById("ib-install").onclick = async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (outcome === "accepted") hideInstallBanner();
      else showInstallBanner();
    };
    document.getElementById("ib-close").onclick = () => {
      localStorage.setItem(LS.installDismissed, "1");
      hideInstallBanner();
    };
    return;
  }

  if (isIOS()) {
    el.innerHTML = `
      <div class="ib-body">
        <div class="ib-title">Add to Home Screen</div>
        <div class="ib-text">
          Tippe in Safari auf
          <svg class="ib-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 16V4m0 0l-4 4m4-4l4 4"/><path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4"/></svg>
          „Teilen" und dann
          <b>„Add to Home Screen"</b>, um die App zu installieren.
        </div>
      </div>
      <button class="ib-close" id="ib-close" aria-label="Schliessen">×</button>
    `;
    el.hidden = false;
    el.style.display = "flex";
    document.getElementById("ib-close").onclick = () => {
      localStorage.setItem(LS.installDismissed, "1");
      hideInstallBanner();
    };
    return;
  }

  hideInstallBanner();
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  showInstallBanner();
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  localStorage.removeItem(LS.installDismissed);
  hideInstallBanner();
});

// Boot
document.addEventListener("DOMContentLoaded", () => {
  // Kiosk-Betrieb: ein einziges Gerät, Login nur via QR-Code (kein gespeichertes Profil)
  loadLocal();
  ensureDeviceId();
  applyPaymentTheme(state.paymentType);
  showInstallBanner();
  document.getElementById("sp-logout").addEventListener("click", () => endSession("manual"));
  ["pointerdown", "keydown", "input", "wheel", "touchstart", "scroll"].forEach(ev =>
    document.addEventListener(ev, bumpSession, { capture: true, passive: true }));
  setInterval(() => {
    if (state.view === "home" && !session.active) { refreshBookings(); loadPrices(); loadStudents(); }
  }, 60000);
  document.querySelectorAll(".tab").forEach(t => {
    t.addEventListener("click", () => switchView(t.dataset.view));
  });
  renderHome();
  refreshBookings();
  loadPrices();
  loadStudents();
  restoreAdminSession();
  startScanner();
});

function loadLocal() {
  try {
    const d = localStorage.getItem(LS.deviceId);
    if (d) state.deviceId = d;
  } catch {}
}

function currentActor() {
  if (!state.profile) return { deviceId: state.deviceId || null };
  return {
    deviceId: state.deviceId,
    firstName: state.profile.firstName,
    lastName: state.profile.lastName,
    idPerson: state.profile.idPerson,
    email: state.profile.email,
  };
}

async function exportAuditLog() {
  try {
    const data = await GH.loadAudit();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${(data.entries || []).length} Audit-Einträge exportiert`, "success");
    return data;
  } catch (e) {
    console.error(e);
    toast("Audit-Log Export fehlgeschlagen: " + e.message, "error");
  }
}
window.exportAuditLog = exportAuditLog;
window.loadAuditLog = () => GH.loadAudit();

async function exportBookingList() {
  try {
    const data = await GH.loadAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `buchungsliste-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${(data.bookings || []).length} Buchungen exportiert`, "success");
    return data;
  } catch (e) {
    console.error(e);
    toast("Buchungslisten-Export fehlgeschlagen: " + e.message, "error");
  }
}
window.exportBookingList = exportBookingList;

// Excel-taugliche CSV (Semikolon, UTF-8 mit BOM), eine Zeile pro Position
async function exportBookingCsv() {
  try {
    const data = await GH.loadAll();
    const bookings = [...(data.bookings || [])].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const cell = (v) => {
      const t = String(v ?? "");
      return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const money = (n) => Number(n || 0).toFixed(2);
    const head = ["Datum", "Buchungs-ID", "Nachname", "Vorname", "ID-Person", "E-Mail", "Jahreskurs",
      "Gastbuchung", "Gastbuchung erfasst von", "Erfasst von ID", "Bezahlt durch",
      "Material", "Position", "Menge", "Einzelpreis", "Betrag", "Buchung total", "Zuschnitte", "Notizen"];
    const rows = [head];
    for (const b of bookings) {
      const base = [
        b.createdAt ? new Date(b.createdAt).toLocaleString("de-CH") : "", b.id, b.lastName, b.firstName, b.idPerson,
        b.email, b.jahreskurs, b.guest ? "ja" : "", b.guest ? ((b.bookedBy && b.bookedBy.name) || "unbekannt") : "",
        (b.bookedBy && b.bookedBy.idPerson) || "", PAYMENT_LABEL[b.paymentType] || b.paymentType || "",
      ];
      const tail = [money(b.total), (b.plates || []).filter(Boolean).join(" | "),
        (b.notes || []).map(n => n.text).filter(Boolean).join(" | ")];
      const items = Array.isArray(b.items) && b.items.length ? b.items : [null];
      for (const it of items) {
        rows.push([...base,
          it ? it.group : "", it ? it.label : "", it ? it.qty : "", it ? money(it.unitPrice) : "",
          it ? money(it.qty * it.unitPrice) : "", ...tail]);
      }
    }
    const csv = "\ufeff" + rows.map(r => r.map(cell).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `buchungsliste-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${bookings.length} Buchungen exportiert`, "success");
  } catch (e) {
    console.error(e);
    toast("Export fehlgeschlagen: " + e.message, "error");
  }
}
window.exportBookingCsv = exportBookingCsv;

function ensureDeviceId() {
  if (state.deviceId) return;
  const id = (crypto.randomUUID && crypto.randomUUID()) ||
    (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  localStorage.setItem(LS.deviceId, id);
  state.deviceId = id;
}

function show(el, displayValue) {
  if (typeof el === "string") el = document.getElementById(el);
  if (!el) return;
  el.hidden = false;
  el.style.display = displayValue || "";
}
function hide(el) {
  if (typeof el === "string") el = document.getElementById(el);
  if (!el) return;
  el.hidden = true;
  el.style.display = "none";
}

function showApp() {
  show("tabs", "flex");
  const adminTab = document.querySelector('.tab[data-view="admin"]');
  if (adminTab) { if (session.isAdmin) show(adminTab); else hide(adminTab); }
}

function switchView(v) {
  state.view = v;
  document.querySelectorAll(".tab").forEach(t => {
    t.classList.toggle("active", t.dataset.view === v);
  });
  renderCurrentView();
}

function renderCurrentView() {
  if (!state.profile || state.view === "home") { renderHome(); return; }
  if (state.view === "book") renderBook();
  else if (state.view === "list") renderList();
  else if (state.view === "edit") renderEdit();
  else if (state.view === "admin") renderAdmin();
}

// Toast
let toastTimer;
function toast(msg, kind) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = "toast" + (kind ? " " + kind : "");
  show(el, "block");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { hide(el); }, 3000);
}

// Modal
let activeModalClose = null;
function closeModal() { if (activeModalClose) activeModalClose(false); }
function modal({ title, body, okText = "OK", cancelText = "Abbrechen", onOk }) {
  return new Promise((resolve) => {
    if (activeModalClose) activeModalClose(false); // offenes Modal ersetzen
    const m = document.getElementById("modal");
    document.getElementById("modal-title").textContent = title;
    const b = document.getElementById("modal-body");
    b.innerHTML = "";
    if (typeof body === "string") b.innerHTML = body;
    else if (body instanceof Node) b.appendChild(body);
    const okBtn = document.getElementById("modal-ok");
    const cancelBtn = document.getElementById("modal-cancel");
    okBtn.textContent = okText;
    cancelBtn.textContent = cancelText;
    okBtn.disabled = false;
    cancelBtn.disabled = false;
    show(m, "flex");
    const close = (val) => {
      hide(m); okBtn.onclick = null; cancelBtn.onclick = null;
      if (activeModalClose === close) activeModalClose = null;
      resolve(val);
    };
    activeModalClose = close;
    okBtn.onclick = async () => {
      if (okBtn.disabled) return;
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      if (onOk) {
        let r;
        try { r = onOk(b); if (r && typeof r.then === "function") r = await r; }
        catch (e) { okBtn.disabled = false; cancelBtn.disabled = false; throw e; }
        if (r === false) { okBtn.disabled = false; cancelBtn.disabled = false; return; }
      }
      close(true);
    };
    cancelBtn.onclick = () => { if (!cancelBtn.disabled) close(false); };
  });
}

// ================= Book =================
function renderBook() {
  if (!state.profile) { renderHome(); return; }
  document.getElementById("page-title").textContent = "Buchen";
  const main = document.getElementById("main");
  const groupsHtml = MATERIALS.map((g, gi) => `
    <details class="material-group" ${gi === 0 ? "open" : ""}>
      <summary>${esc(g.group)}</summary>
      ${g.items.map(it => renderMaterialRow(it)).join("")}
    </details>
  `).join("");
  const warnHtml = GH.hasToken() ? "" : `<div class="hint" style="border-color:var(--danger); color:var(--danger)">Buchungs-Token nicht konfiguriert. Bitte Repository-Secret <code>MA_GITHUB_TOKEN</code> setzen und Pages neu deployen.</div>`;
  main.innerHTML = `
    <div class="card">
      <h2 id="who">Eingeloggt als ${esc(state.profile.firstName)} ${esc(state.profile.lastName)}</h2>
      <p class="muted">Wähle Materialien und Mengen. Mehrfachauswahl möglich.</p>
    </div>
    ${warnHtml}
    ${groupsHtml}
    ${mdfCardHtml()}
    ${platesCardHtml(state.plates, { idPrefix: "p-cart" })}
    <div class="summary-bar">
      <div class="payment-row">
        <span class="lbl">Bezahlt durch</span>
        ${paymentToggleHtml(state.paymentType, "pt-cart")}
      </div>
      <div class="total"><span class="lbl">Total</span><span id="total" class="val">${formatCHF(0)}</span></div>
      <button id="book-btn" class="btn primary block" disabled>Buchen</button>
      <button id="guest-btn" class="btn neutral block" style="margin-top:8px" disabled>Eine Gastbuchung tätigen</button>
    </div>
  `;
  main.querySelectorAll(".qty-control").forEach(c => bindQty(c));
  bindPaymentToggle(main, (pt) => { state.paymentType = pt; });
  bindPlatesControl(main, state, "p-cart", updateTotal);
  bindMdf(main);
  document.getElementById("book-btn").onclick = submitBooking;
  document.getElementById("guest-btn").onclick = submitGuestBooking;
  updateTotal();
}

function renderMaterialRow(it) {
  const qty = state.cart[it.id] || 0;
  return `
    <div class="material-row" data-id="${it.id}">
      <div class="label">
        <span class="name">${esc(it.label)}</span>
        <span class="price">${formatCHF(it.price)} / Stk.</span>
      </div>
      <div class="qty-control" data-id="${it.id}">
        <button data-act="dec" aria-label="Weniger">−</button>
        <input type="number" min="0" max="999" value="${qty}" />
        <button data-act="inc" aria-label="Mehr">+</button>
      </div>
      <div class="sub" data-sub="${it.id}">${formatCHF(qty * it.price)}</div>
    </div>
  `;
}

function bindQty(ctrl) {
  const id = ctrl.dataset.id;
  const input = ctrl.querySelector("input");
  const setQty = (n) => {
    n = Math.max(0, Math.min(999, n | 0));
    state.cart[id] = n;
    input.value = n;
    const sub = document.querySelector(`[data-sub="${id}"]`);
    if (sub) sub.textContent = formatCHF(n * MATERIAL_INDEX[id].price);
    updateTotal();
  };
  ctrl.querySelector('[data-act="inc"]').onclick = () => setQty((state.cart[id] || 0) + 1);
  ctrl.querySelector('[data-act="dec"]').onclick = () => setQty((state.cart[id] || 0) - 1);
  input.oninput = () => setQty(parseInt(input.value || "0", 10));
}

// ---- MDF nach Fläche ----
function fmtNum(n, d = 2) { return Number(n).toLocaleString("de-CH", { maximumFractionDigits: d }); }

function mdfCardHtml() {
  const opts = mdfThicknesses().map(t => {
    const p = MDF_PRICES[String(t)];
    return `<option value="${t}" ${p == null ? "disabled" : ""}>${t} mm${p == null ? " (kein Preis)" : ` – ${formatCHF(p)} / m²`}</option>`;
  }).join("");
  return `
    <details class="material-group mdf-group" ${state.mdf.length ? "open" : ""}>
      <summary>MDF (Preis nach Fläche)</summary>
      <div class="mdf-form">
        <p class="muted mdf-hint">Dies ist keine automatische Bestellung, hier nur bestellte Platten verbuchen.</p>
        <label class="field"><span>Stärke</span><select id="mdf-t"><option value="">– Stärke wählen –</option>${opts}</select></label>
        <div class="mdf-dims">
          <label class="field"><span>Länge (cm)</span><input id="mdf-l" type="number" inputmode="decimal" min="0" step="0.1" /></label>
          <label class="field"><span>Breite (cm)</span><input id="mdf-w" type="number" inputmode="decimal" min="0" step="0.1" /></label>
        </div>
        <div id="mdf-preview" class="mdf-preview muted"></div>
        <button id="mdf-add" type="button" class="btn block" disabled>MDF hinzufügen</button>
      </div>
      <div id="mdf-list" class="mdf-list"></div>
    </details>`;
}

function mdfItem(m) {
  const pr = mdfPiecePrice(m.t, m.l, m.w);
  if (!pr) return null;
  return {
    materialId: `mdf-${m.t}`,
    label: `${m.t} mm, ${fmtNum(m.l, 1)} × ${fmtNum(m.w, 1)} cm (${pr.area.toFixed(2)} m² à ${formatCHF(pr.m2Price)})`,
    group: "MDF",
    unitPrice: pr.price,
    qty: 1,
    mdf: { thickness: m.t, lengthCm: m.l, widthCm: m.w, areaM2: Math.round(pr.area * 10000) / 10000, m2Price: pr.m2Price },
  };
}

function renderMdfList() {
  const el = document.getElementById("mdf-list");
  if (!el) return;
  el.innerHTML = state.mdf.map((m, i) => {
    const it = mdfItem(m);
    return `<div class="mdf-line">
      <span>${it ? esc(it.label) : `${m.t} mm, ${fmtNum(m.l, 1)} × ${fmtNum(m.w, 1)} cm – kein Preis`}</span>
      <b>${it ? formatCHF(it.unitPrice) : "–"}</b>
      <button type="button" class="mdf-del" data-mdf-del="${i}" aria-label="Entfernen">✕</button>
    </div>`;
  }).join("");
  el.querySelectorAll("[data-mdf-del]").forEach(b => b.onclick = () => {
    state.mdf.splice(+b.dataset.mdfDel, 1);
    renderMdfList();
    updateTotal();
  });
}

function bindMdf(container) {
  const tEl = container.querySelector("#mdf-t");
  if (!tEl) return;
  const lEl = container.querySelector("#mdf-l");
  const wEl = container.querySelector("#mdf-w");
  const prev = container.querySelector("#mdf-preview");
  const add = container.querySelector("#mdf-add");
  const num = (el) => Number(String(el.value).replace(",", "."));
  const calc = () => {
    const t = Number(tEl.value), l = num(lEl), w = num(wEl);
    const pr = t ? mdfPiecePrice(t, l, w) : null;
    add.disabled = !pr || pr.price <= 0;
    prev.textContent = pr ? `${pr.area.toFixed(2)} m² × ${formatCHF(pr.m2Price)} / m² = ${formatCHF(pr.price)}` : "";
    return pr && { t, l, w };
  };
  [tEl, lEl, wEl].forEach(el => { el.oninput = calc; el.onchange = calc; });
  add.onclick = () => {
    const m = calc();
    if (!m) return;
    state.mdf.push(m);
    lEl.value = ""; wEl.value = "";
    calc();
    renderMdfList();
    updateTotal();
  };
  calc();
  renderMdfList();
}

function cartItems() {
  const items = Object.entries(state.cart)
    .filter(([id, q]) => q > 0 && MATERIAL_INDEX[id])
    .map(([id, q]) => ({
      materialId: id,
      label: MATERIAL_INDEX[id].label,
      group: MATERIAL_INDEX[id].group,
      unitPrice: MATERIAL_INDEX[id].price,
      qty: q,
    }));
  for (const m of state.mdf) {
    const it = mdfItem(m);
    if (it) items.push(it);
  }
  return items;
}
function cartTotal() {
  return cartItems().reduce((s, i) => s + i.qty * i.unitPrice, 0);
}
function cartItemCount() {
  return cartItems().reduce((a, i) => a + i.qty, 0);
}

function updateTotal() {
  const t = cartTotal();
  const el = document.getElementById("total");
  if (el) el.textContent = formatCHF(t);
  const hasContent = cartItemCount() > 0 || platesNonEmpty(state.plates).length > 0;
  const btn = document.getElementById("book-btn");
  if (btn) btn.disabled = !hasContent;
  const gbtn = document.getElementById("guest-btn");
  if (gbtn) gbtn.disabled = !hasContent;
}

async function submitGuestBooking() {
  const plates = platesNonEmpty(state.plates);
  if (cartItemCount() === 0 && plates.length === 0) {
    toast("Bitte zuerst Materialien oder Zuschnitte wählen", "error");
    return;
  }
  if (!GH.hasToken()) {
    toast("Buchungs-Token fehlt – siehe Hinweis oben", "error");
    return;
  }
  const wrap = document.createElement("div");
  wrap.innerHTML = `
    <p class="muted" style="margin-top:0">Person suchen (Nach- oder Vorname) und aus der Liste auswählen. Die Buchung wird ihrem Konto zugewiesen.</p>
    <label class="field"><span>Nachname *</span><input id="g-last" type="text" autocomplete="off" autocapitalize="words" /></label>
    <label class="field"><span>Vorname *</span><input id="g-first" type="text" autocomplete="off" autocapitalize="words" /></label>
    <div id="g-sugg" class="sugg"></div>
    <div id="g-sel" class="hint" hidden></div>
  `;
  const people = knownPeople().filter(p => p.idPerson !== state.profile.idPerson);
  const lastEl = wrap.querySelector("#g-last");
  const firstEl = wrap.querySelector("#g-first");
  const suggEl = wrap.querySelector("#g-sugg");
  const selEl = wrap.querySelector("#g-sel");
  let selected = null;
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const renderSugg = () => {
    const ql = norm(lastEl.value), qf = norm(firstEl.value);
    if (selected || (!ql && !qf)) { suggEl.innerHTML = ""; return; }
    const hits = people.filter(p => {
      const l = norm(p.lastName), f = norm(p.firstName);
      const okL = !ql || l.startsWith(ql) || l.split(/[\s-]+/).some(w => w.startsWith(ql)) || (!qf && f.startsWith(ql));
      const okF = !qf || f.startsWith(qf) || f.split(/[\s-]+/).some(w => w.startsWith(qf));
      return okL && okF;
    }).slice(0, 8);
    suggEl.innerHTML = hits.length
      ? hits.map((p, i) => `<button type="button" class="sugg-item" data-i="${i}"><b>${esc(p.lastName)}, ${esc(p.firstName)}</b><span>${esc(p.jahreskurs || "")}</span></button>`).join("")
      : `<div class="sugg-empty">Keine Person gefunden</div>`;
    suggEl.querySelectorAll(".sugg-item").forEach(btn => {
      btn.onclick = () => select(hits[+btn.dataset.i]);
    });
  };
  const select = (p) => {
    selected = p;
    lastEl.value = p.lastName;
    firstEl.value = p.firstName;
    suggEl.innerHTML = "";
    selEl.innerHTML = `Zugewiesen an <b>${esc(p.firstName)} ${esc(p.lastName)}</b> · ID ${esc(p.idPerson)}${p.jahreskurs ? ` · ${esc(p.jahreskurs)}` : ""}`;
    selEl.hidden = false;
  };
  const onType = () => {
    if (selected) { selected = null; selEl.hidden = true; }
    renderSugg();
  };
  lastEl.oninput = onType;
  firstEl.oninput = onType;
  setTimeout(() => lastEl.focus(), 50);
  const guest = {};
  const ok = await modal({
    title: "Gastbuchung – Person",
    body: wrap,
    okText: "Weiter",
    onOk: () => {
      if (!selected) { toast("Bitte Person aus der Liste auswählen", "error"); return false; }
      Object.assign(guest, {
        firstName: selected.firstName,
        lastName: selected.lastName,
        idPerson: selected.idPerson,
        email: selected.email || "",
        jahreskurs: selected.jahreskurs || "",
      });
    },
  });
  if (!ok) return;

  const items = cartItems();
  const total = cartTotal();
  let guestPaymentType = state.paymentType;
  const confirmWrap = document.createElement("div");
  confirmWrap.innerHTML = `
    <p class="muted" style="margin-top:0">Für: <b>${esc(guest.firstName)} ${esc(guest.lastName)}</b> · ID ${esc(guest.idPerson)}</p>
    ${items.length ? `<ul style="margin:0 0 10px; padding-left:18px; font-size:14px">
      ${items.map(i => `<li>${esc(i.group)} — ${esc(i.label)} × ${i.qty} = ${formatCHF(i.qty * i.unitPrice)}</li>`).join("")}
    </ul>` : ""}
    ${plates.length ? `<div class="confirm-plates"><div class="confirm-plates-title">Platten Zuschnitte</div>
      <ul style="margin:0 0 10px; padding-left:18px; font-size:13px">
        ${plates.map(p => `<li>${esc(p)}</li>`).join("")}
      </ul></div>` : ""}
    <div class="payment-row" style="margin:10px 0; padding-top:10px; border-top:1px solid var(--border)">
      <span class="lbl">Bezahlt durch</span>
      ${paymentToggleHtml(guestPaymentType, "pt-guest-confirm")}
    </div>
    <div style="display:flex; justify-content:space-between; font-weight:600; padding-top:8px; border-top:1px solid var(--border)">
      <span>Total</span><span>${formatCHF(total)}</span>
    </div>
    <p class="muted" style="font-size:12px; margin-top:10px">Die Buchung erscheint im Konto von ${esc(guest.firstName)} ${esc(guest.lastName)}.</p>`;
  bindPaymentToggle(confirmWrap, (pt) => { guestPaymentType = pt; });
  const confirmed = await modal({ title: "Gastbuchung bestätigen", body: confirmWrap, okText: "Buchen" });
  if (!confirmed) return;

  const booking = {
    id: newId(),
    deviceId: "guest",
    guest: true,
    createdAt: new Date().toISOString(),
    ...guest,
    bookedBy: { idPerson: state.profile.idPerson, name: `${state.profile.firstName} ${state.profile.lastName}`.trim() },
    paymentType: guestPaymentType,
    items,
    plates,
    total,
    notes: [],
  };
  try {
    await GH.addBooking(booking, currentActor());
    toast("Gastbuchung gespeichert", "success");
    state.cart = {};
    state.plates = [""];
    state.mdf = [];
    await refreshBookings();
    renderBook();
  } catch (e) {
    console.error(e);
    toast("Fehler: " + e.message, "error");
  }
}

async function submitBooking() {
  const plates = platesNonEmpty(state.plates);
  if (cartItemCount() === 0 && plates.length === 0) return;
  if (!GH.hasToken()) {
    toast("Buchungs-Token fehlt – siehe Hinweis oben", "error");
    return;
  }
  const items = cartItems();
  const total = cartTotal();

  const wrap = document.createElement("div");
  wrap.innerHTML = `
    ${items.length ? `<ul style="margin:0 0 10px; padding-left:18px; font-size:14px">
      ${items.map(i => `<li>${esc(i.group)} — ${esc(i.label)} × ${i.qty} = ${formatCHF(i.qty * i.unitPrice)}</li>`).join("")}
    </ul>` : ""}
    ${plates.length ? `<div class="confirm-plates"><div class="confirm-plates-title">Platten Zuschnitte</div>
      <ul style="margin:0 0 10px; padding-left:18px; font-size:13px">
        ${plates.map(p => `<li>${esc(p)}</li>`).join("")}
      </ul></div>` : ""}
    <div class="payment-row" style="margin:10px 0; padding-top:10px; border-top:1px solid var(--border)">
      <span class="lbl">Bezahlt durch</span>
      ${paymentToggleHtml(state.paymentType, "pt-confirm")}
    </div>
    <div style="display:flex; justify-content:space-between; font-weight:600; padding-top:8px; border-top:1px solid var(--border)">
      <span>Total</span><span>${formatCHF(total)}</span>
    </div>`;
  bindPaymentToggle(wrap, (pt) => { state.paymentType = pt; });
  const ok = await modal({ title: "Buchung bestätigen", body: wrap, okText: "Buchen" });
  if (!ok) return;

  const btn = document.getElementById("book-btn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Speichern …';

  const booking = {
    id: newId(),
    deviceId: state.deviceId,
    createdAt: new Date().toISOString(),
    firstName: state.profile.firstName,
    lastName: state.profile.lastName,
    idPerson: state.profile.idPerson,
    email: state.profile.email,
    jahreskurs: state.profile.jahreskurs,
    paymentType: state.paymentType,
    items,
    plates,
    total,
    notes: [],
  };
  try {
    await GH.addBooking(booking, currentActor());
    toast("Buchung gespeichert", "success");
    state.cart = {};
    state.plates = [""];
    state.mdf = [];
    await refreshBookings();
    renderBook();
  } catch (e) {
    console.error(e);
    toast("Fehler: " + e.message, "error");
    btn.disabled = false;
    btn.textContent = "Buchen";
  }
}

// ================= List =================
async function refreshBookings() {
  try {
    const data = await GH.loadAll();
    state.bookings = Array.isArray(data.bookings) ? data.bookings : [];
    if (state.view === "home") renderListContent();
    if (state.view === "list") renderList();
    if (state.view === "edit") renderEdit();
  } catch (e) {
    console.error(e);
  }
}

function bookingSearchHaystack(b) {
  const parts = [
    b.firstName, b.lastName, b.idPerson, b.email, b.jahreskurs,
    b.paymentType, b.guest ? "gast gastbuchung" : "", b.bookedBy && b.bookedBy.name,
    ...(Array.isArray(b.items) ? b.items.flatMap(i => [i.group, i.label]) : []),
    ...(Array.isArray(b.plates) ? b.plates : []),
    ...(Array.isArray(b.notes) ? b.notes.flatMap(n => [n.text, n.author]) : []),
  ];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

function matchesSearch(b, q) {
  if (!q) return true;
  return bookingSearchHaystack(b).includes(q.toLowerCase());
}

function renderList() {
  document.getElementById("page-title").textContent = "Buchungsliste";
  const main = document.getElementById("main");
  main.innerHTML = `
    ${perPersonSummaryHtml()}
    ${listSearchHtml()}
    <div id="list" class="booking-list"></div>
  `;
  bindListSearch();
  bindPerPersonInteractions();
  renderListContent();
}

function listSearchHtml() {
  return `
    <div class="card search-card">
      <div class="search-wrap">
        <input id="search-listing" class="search-input" type="search" placeholder="Suchen … (Name, ID, Material, Notiz, …)" value="${esc(state.searchListing || "")}" autocomplete="off" />
        <button type="button" class="search-clear" id="search-listing-clear" aria-label="Suche löschen" ${state.searchListing ? "" : "hidden"}>×</button>
      </div>
    </div>`;
}

function bindListSearch() {
  const searchEl = document.getElementById("search-listing");
  const clearEl = document.getElementById("search-listing-clear");
  const syncClear = () => { if (clearEl) clearEl.hidden = !searchEl.value; };
  if (searchEl) {
    searchEl.oninput = (e) => {
      state.searchListing = e.target.value;
      syncClear();
      renderListContent();
    };
    searchEl.onfocus = (e) => { if (e.target.value) e.target.select(); };
  }
  if (clearEl) {
    clearEl.onclick = () => {
      state.searchListing = "";
      searchEl.value = "";
      syncClear();
      renderListContent();
      searchEl.focus();
    };
  }
}

function renderListContent() {
  const list = document.getElementById("list");
  if (!list) return;
  const q = (state.searchListing || "").trim();
  const filtered = state.bookings.filter(b => matchesSearch(b, q));
  const sorted = [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!sorted.length) {
    list.innerHTML = `<div class="empty">${q ? "Keine Treffer." : "Noch keine Buchungen."}</div>`;
    return;
  }
  const readOnly = !state.profile;
  list.innerHTML = sorted.map(b => bookingCardHtml(b, { clickToEdit: !readOnly, readOnly })).join("");
  bindBookingActions(list, { clickToEdit: !readOnly });
}

function perPersonSummaryHtml() {
  if (!state.bookings.length) return "";
  const groups = new Map();
  for (const b of state.bookings) {
    const key = `${b.idPerson || "?"}|${b.firstName || ""} ${b.lastName || ""}`;
    if (!groups.has(key)) {
      groups.set(key, {
        idPerson: b.idPerson || "?",
        name: `${b.firstName || ""} ${b.lastName || ""}`.trim() || "—",
        privat: 0, institut: 0, count: 0,
      });
    }
    const g = groups.get(key);
    const pt = b.paymentType === "institut" ? "institut" : "privat";
    g[pt] += Number(b.total) || 0;
    g.count++;
  }
  const sorted = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
  const totals = sorted.reduce((acc, g) => ({ privat: acc.privat + g.privat, institut: acc.institut + g.institut }), { privat: 0, institut: 0 });
  return `
    <details class="card per-person" ${state.ppOpen ? "open" : ""} id="per-person-details">
      <summary><b>Übersicht pro Person</b> <span class="muted">— Privat ${formatCHF(totals.privat)} · Institut ${formatCHF(totals.institut)}</span></summary>
      <div class="search-wrap">
        <input id="search-person" class="search-input" type="search" placeholder="Person suchen …" value="${esc(state.searchPerson || "")}" autocomplete="off" />
        <button type="button" class="search-clear" id="search-person-clear" aria-label="Suche löschen" ${state.searchPerson ? "" : "hidden"}>×</button>
      </div>
      <table class="pp-table">
        <thead><tr><th>Person</th><th>Privat</th><th>Institut</th></tr></thead>
        <tbody>
          ${sorted.map(g => {
            const hay = `${g.name} ${g.idPerson}`.toLowerCase();
            return `
            <tr class="pp-row" data-search="${esc(hay)}" data-idperson="${esc(g.idPerson)}" data-name="${esc(g.name)}">
              <td><div class="pp-name pp-name-clickable">${esc(g.name)}</div><div class="pp-id">${["3388", "?", ""].includes(String(g.idPerson).trim()) ? "" : `ID ${esc(g.idPerson)} · `}${g.count} Buchung${g.count === 1 ? "" : "en"}</div></td>
              <td class="num">${formatCHF(g.privat)}</td>
              <td class="num">${formatCHF(g.institut)}</td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    </details>
  `;
}

function bindPerPersonInteractions() {
  const det = document.getElementById("per-person-details");
  if (det) {
    det.addEventListener("toggle", () => { state.ppOpen = det.open; });
  }
  const searchInput = document.getElementById("search-person");
  const personClear = document.getElementById("search-person-clear");
  if (searchInput) {
    const applyFilter = () => {
      const q = (state.searchPerson || "").toLowerCase().trim();
      document.querySelectorAll(".pp-row").forEach(row => {
        const hay = row.dataset.search || "";
        row.style.display = (!q || hay.includes(q)) ? "" : "none";
      });
      if (personClear) personClear.hidden = !searchInput.value;
    };
    searchInput.oninput = (e) => {
      state.searchPerson = e.target.value;
      applyFilter();
    };
    searchInput.onclick = (e) => e.stopPropagation();
    searchInput.onfocus = (e) => { if (e.target.value) e.target.select(); };
    if (personClear) {
      personClear.onclick = (e) => {
        e.stopPropagation();
        state.searchPerson = "";
        searchInput.value = "";
        applyFilter();
        searchInput.focus();
      };
    }
    applyFilter();
  }
  document.querySelectorAll(".pp-row").forEach(row => {
    row.onclick = () => {
      const id = row.dataset.idperson;
      // Fallback auf den Namen, wenn keine ID-Person hinterlegt ist (leer, "?" oder intern)
      const useId = id && id !== "?" && id !== "3388";
      state.searchListing = useId ? id : (row.dataset.name || "");
      const input = document.getElementById("search-listing");
      if (input) input.value = state.searchListing;
      const listClear = document.getElementById("search-listing-clear");
      if (listClear) listClear.hidden = !state.searchListing;
      // Dropdown schliessen, damit die einzelnen Buchungen sichtbar werden
      if (det) { det.open = false; state.ppOpen = false; }
      renderListContent();
      const listEl = document.getElementById("list");
      if (listEl) listEl.scrollIntoView({ behavior: "smooth", block: "start" });
    };
  });
}

function hasFullAccess() {
  return !!(state.profile && session.isAdmin);
}

function isOwnBooking(b) {
  if (!b) return false;
  if (hasFullAccess()) return true;
  if (b.deviceId && b.deviceId === state.deviceId) return true;
  if (state.profile && state.profile.idPerson && b.idPerson === state.profile.idPerson) return true;
  // Gastbuchung: auch die Person, welche sie erfasst hat
  if (state.profile && state.profile.idPerson && b.bookedBy && b.bookedBy.idPerson === state.profile.idPerson) return true;
  return false;
}

function bookingCardHtml(b, opts = {}) {
  const own = !opts.readOnly && isOwnBooking(b);
  const date = new Date(b.createdAt);
  const when = date.toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" });
  const notes = Array.isArray(b.notes) ? b.notes : [];
  const notesHtml = notes.length ? `
    <div class="notes">
      <div class="notes-title">Notizen</div>
      ${notes.map(n => {
        const ownNote = n.authorDeviceId && n.authorDeviceId === state.deviceId && n.id;
        return `
        <div class="note">
          <div class="note-text">${esc(n.text)}</div>
          <div class="note-foot">
            <span class="note-meta">— ${esc(n.author || "?")} · ${esc(new Date(n.createdAt).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" }))}</span>
            ${ownNote ? `<button class="note-del" title="Notiz löschen" data-del-note="${esc(b.id)}|${esc(n.id)}">×</button>` : ""}
          </div>
        </div>`;
      }).join("")}
    </div>` : "";
  const tags = [];
  if (b.guest) tags.push(`<span class="tag tag-guest">Gastbuchung</span>`);
  if (own) tags.push(`<span class="tag tag-own">Eigene</span>`);
  const pt = b.paymentType || "privat";
  tags.push(`<span class="tag tag-pt tag-pt-${pt}">${esc(PAYMENT_LABEL[pt] || pt)}</span>`);
  const clickable = own && opts.clickToEdit;
  const plates = Array.isArray(b.plates) ? b.plates.filter(Boolean) : [];
  const platesHtml = plates.length ? `
    <div class="card-plates">
      <div class="card-plates-title">Platten Zuschnitte</div>
      <ul>${plates.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
    </div>` : "";
  return `
    <div class="booking-item ${own ? "own" : ""} ${b.guest ? "guest" : ""} ${clickable ? "clickable" : ""}"
         ${clickable ? `data-direct-edit="${esc(b.id)}"` : ""}>
      ${tags.length ? `<div class="tags">${tags.join("")}</div>` : ""}
      <div class="head">
        <span class="who">${esc(b.firstName)} ${esc(b.lastName)}</span>
        <span class="when">${esc(when)}</span>
      </div>
      ${(() => {
        const id = String(b.idPerson ?? "").trim();
        const meta = [b.jahreskurs, id && id !== "3388" ? `ID ${id}` : ""].filter(Boolean).map(esc).join(" · ");
        return meta ? `<div class="meta">${meta}</div>` : "";
      })()}
      ${b.guest ? `<div class="booked-by">Gastbuchung erfasst von <b>${esc((b.bookedBy && b.bookedBy.name) || "unbekannt")}</b></div>` : ""}
      ${b.items && b.items.length ? `<ul>
        ${b.items.map(i => `<li>${esc(i.group)} — ${esc(i.label)} × ${i.qty} <span class="muted">(${formatCHF(i.qty * i.unitPrice)})</span></li>`).join("")}
      </ul>` : ""}
      ${platesHtml}
      ${notesHtml}
      <div class="foot">
        <span class="sum">${formatCHF(b.total)}</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
          ${opts.readOnly ? "" : `<button class="btn small" data-note="${esc(b.id)}">Notiz +</button>`}
          ${own && opts.withActions ? `
            <button class="btn small" data-edit="${esc(b.id)}">Bearbeiten</button>
            <button class="btn small danger" data-del="${esc(b.id)}">Löschen</button>` : ""}
        </div>
      </div>
    </div>
  `;
}

function bindBookingActions(container, opts = {}) {
  container.querySelectorAll("[data-note]").forEach(btn => {
    btn.onclick = (e) => { e.stopPropagation(); addNoteToBooking(btn.dataset.note); };
  });
  container.querySelectorAll("[data-edit]").forEach(btn => {
    btn.onclick = (e) => { e.stopPropagation(); editBooking(btn.dataset.edit); };
  });
  container.querySelectorAll("[data-del]").forEach(btn => {
    btn.onclick = (e) => { e.stopPropagation(); deleteBooking(btn.dataset.del); };
  });
  container.querySelectorAll("[data-del-note]").forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const [bid, nid] = btn.dataset.delNote.split("|");
      deleteNoteFromBooking(bid, nid);
    };
  });
  if (opts.clickToEdit) {
    container.querySelectorAll("[data-direct-edit]").forEach(card => {
      card.onclick = () => editBooking(card.dataset.directEdit);
    });
  }
}

async function addNoteToBooking(id) {
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;
  if (!GH.hasToken()) { toast("Buchungs-Token fehlt", "error"); return; }
  const wrap = document.createElement("div");
  wrap.innerHTML = `
    <p class="muted" style="margin-top:0">Notiz zu Buchung von <b>${esc(b.firstName)} ${esc(b.lastName)}</b> hinzufügen.</p>
    <label class="field"><span>Text *</span><textarea id="n-text" rows="4" placeholder="Notiz …"></textarea></label>
  `;
  let text = null;
  const ok = await modal({
    title: "Notiz hinzufügen",
    body: wrap,
    okText: "Speichern",
    onOk: (root) => {
      const t = root.querySelector("#n-text").value.trim();
      if (!t) { toast("Notiz darf nicht leer sein", "error"); return false; }
      text = t;
    },
  });
  if (!ok || !text) return;
  const note = {
    id: newId(),
    text,
    author: state.profile ? `${state.profile.firstName} ${state.profile.lastName}` : "Anonym",
    authorDeviceId: state.deviceId,
    createdAt: new Date().toISOString(),
  };
  try {
    await GH.addNote(id, note, currentActor());
    toast("Notiz gespeichert", "success");
    await refreshBookings();
  } catch (e) {
    toast("Fehler: " + e.message, "error");
  }
}

async function deleteNoteFromBooking(bookingId, noteId) {
  const ok = await modal({
    title: "Notiz löschen?",
    body: "Diese Aktion kann nicht rückgängig gemacht werden.",
    okText: "Löschen",
  });
  if (!ok) return;
  try {
    await GH.deleteNote(bookingId, noteId, state.deviceId, currentActor());
    toast("Notiz gelöscht", "success");
    await refreshBookings();
  } catch (e) {
    toast("Fehler: " + e.message, "error");
  }
}

// ================= Edit =================
function renderEdit() {
  document.getElementById("page-title").textContent = "Buchungen anpassen";
  const main = document.getElementById("main");
  const own = state.bookings
    .filter(b => isOwnBooking(b))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const totals = own.reduce((acc, b) => {
    const pt = b.paymentType === "institut" ? "institut" : "privat";
    acc[pt] += Number(b.total) || 0;
    return acc;
  }, { privat: 0, institut: 0 });
  main.innerHTML = `
    <div class="card">
      <h2>Deine Buchungen</h2>
      <p class="muted">Deine Buchungen (ID-Person ${esc(state.profile.idPerson)}), neueste zuoberst.</p>
      <div class="totals-grid">
        <div class="totals-cell">
          <div class="totals-label">Privat</div>
          <div class="totals-value">${formatCHF(totals.privat)}</div>
        </div>
        <div class="totals-cell">
          <div class="totals-label">Institut</div>
          <div class="totals-value totals-institut">${formatCHF(totals.institut)}</div>
        </div>
      </div>
    </div>
    <div id="own-list" class="booking-list"></div>
  `;
  const list = document.getElementById("own-list");
  if (!own.length) {
    list.innerHTML = `<div class="empty">Keine eigenen Buchungen vorhanden.</div>`;
    return;
  }
  list.innerHTML = own.map(b => bookingCardHtml(b, { withActions: true })).join("");
  bindBookingActions(list);
}

async function editBooking(id) {
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;
  let editedPaymentType = b.paymentType || "privat";
  const hasPlates = Array.isArray(b.plates) && b.plates.filter(Boolean).length > 0;
  const editPlates = { plates: hasPlates ? [...b.plates.filter(Boolean)] : [] };
  const wrap = document.createElement("div");
  wrap.innerHTML = `<p class="muted" style="margin-top:0">Mengen anpassen (0 = entfernen)</p>` +
    b.items.map((it, i) => `
      <div class="material-row" style="border:1px solid var(--border); border-radius:8px; margin-bottom:8px">
        <div class="label">
          <span class="name">${esc(it.group)} — ${esc(it.label)}</span>
          <span class="price">${formatCHF(it.unitPrice)} / Stk.</span>
        </div>
        <div class="qty-control">
          <button data-act="dec" data-i="${i}">−</button>
          <input type="number" min="0" max="999" data-i="${i}" value="${it.qty}" />
          <button data-act="inc" data-i="${i}">+</button>
        </div>
      </div>
    `).join("") +
    (hasPlates ? platesCardHtml(editPlates.plates, {
      idPrefix: "p-edit",
      noAdd: true,
      hint: "",
    }) : "") +
    `<div class="payment-row" style="margin-top:10px">
       <span class="lbl">Bezahlt durch</span>
       ${paymentToggleHtml(editedPaymentType, "pt-edit")}
     </div>`;

  const newQtys = b.items.map(i => i.qty);
  const refreshInputs = () => {
    wrap.querySelectorAll("input[data-i]").forEach(inp => {
      inp.value = newQtys[+inp.dataset.i];
    });
  };
  wrap.querySelectorAll("button[data-act]").forEach(btn => {
    btn.onclick = () => {
      const i = +btn.dataset.i;
      newQtys[i] = Math.max(0, newQtys[i] + (btn.dataset.act === "inc" ? 1 : -1));
      refreshInputs();
    };
  });
  wrap.querySelectorAll("input[data-i]").forEach(inp => {
    inp.oninput = () => { newQtys[+inp.dataset.i] = Math.max(0, parseInt(inp.value || "0", 10)); };
  });
  bindPaymentToggle(wrap, (pt) => { editedPaymentType = pt; });
  if (hasPlates) bindPlatesControl(wrap, editPlates, "p-edit");

  let patch = null;
  const ok = await modal({
    title: "Buchung anpassen",
    body: wrap,
    okText: "Speichern",
    onOk: () => {
      const newItems = b.items
        .map((it, i) => ({ ...it, qty: newQtys[i] }))
        .filter(it => it.qty > 0);
      const newPlates = hasPlates ? platesNonEmpty(editPlates.plates) : (Array.isArray(b.plates) ? b.plates : []);
      if (!newItems.length && newPlates.length === 0) { toast("Mindestens eine Position oder ein Zuschnitt nötig (oder löschen)", "error"); return false; }
      patch = {
        items: newItems,
        plates: newPlates,
        total: newItems.reduce((s, it) => s + it.qty * it.unitPrice, 0),
        paymentType: editedPaymentType,
      };
    },
  });
  if (!ok || !patch) return;
  try {
    await GH.updateBooking(id, state.deviceId, state.profile && state.profile.idPerson, patch, currentActor());
    toast("Gespeichert", "success");
    await refreshBookings();
  } catch (e) {
    toast("Fehler: " + e.message, "error");
  }
}

async function deleteBooking(id) {
  const ok = await modal({
    title: "Buchung löschen?",
    body: "Diese Aktion kann nicht rückgängig gemacht werden.",
    okText: "Löschen",
  });
  if (!ok) return;
  try {
    await GH.deleteBooking(id, state.deviceId, state.profile && state.profile.idPerson, currentActor());
    toast("Gelöscht", "success");
    await refreshBookings();
  } catch (e) {
    toast("Fehler: " + e.message, "error");
  }
}

// ================= Helpers =================
function val(id) { return document.getElementById(id).value.trim(); }
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ================= Übersicht (nicht eingeloggt) =================
function renderHome() {
  state.view = "home";
  hide("tabs");
  applyPaymentTheme("privat");
  document.getElementById("page-title").textContent = "Buchungsübersicht";
  const main = document.getElementById("main");
  main.innerHTML = `
    <div class="card scan-card">
      <h2>QR-Code vor die Kamera halten</h2>
      <p class="muted" id="cam-hint">Zum Einloggen deinen persönlichen QR-Code vor die Kamera halten.</p>
      <button id="cam-start" class="btn primary block" hidden>Kamera aktivieren</button>
    </div>
    ${listSearchHtml()}
    <div id="list" class="booking-list"></div>
  `;
  document.getElementById("cam-start").onclick = startScanner;
  updateCamUi();
  bindListSearch();
  renderListContent();
}

// ================= Personen (für Gastbuchung) =================
// Quelle: data/students.json (aus tools/make_qr_pdf.py) + alle Personen aus bisherigen Buchungen
async function loadStudents() {
  try {
    const data = await GH.loadStudents();
    state.students = Array.isArray(data.students) ? data.students : [];
  } catch (e) {
    console.warn("Personenliste konnte nicht geladen werden:", e);
  }
}

function knownPeople() {
  const map = new Map();
  const add = (p) => {
    const idPerson = String(p.idPerson || "").trim();
    const firstName = String(p.firstName || "").trim();
    const lastName = String(p.lastName || "").trim();
    if (!idPerson || idPerson === ADMIN_ID || !firstName || !lastName || firstName === "–") return;
    const key = `${idPerson}|${firstName}|${lastName}`;
    const prev = map.get(key) || {};
    map.set(key, {
      idPerson, firstName, lastName,
      email: p.email || prev.email || "",
      jahreskurs: p.jahreskurs || prev.jahreskurs || "",
    });
  };
  [...state.bookings].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).forEach(add);
  (state.students || []).forEach(add);
  return [...map.values()].sort((a, b) =>
    a.lastName.localeCompare(b.lastName, "de") || a.firstName.localeCompare(b.firstName, "de"));
}

// ================= Preise (änderbar durch Admin) =================
const DEFAULT_PRICES = Object.fromEntries(Object.values(MATERIAL_INDEX).map(m => [m.id, m.price]));

function applyPrices(prices) {
  for (const g of MATERIALS) {
    for (const it of g.items) {
      const p = prices && Number(prices[it.id]);
      it.price = Number.isFinite(p) && p >= 0 ? p : DEFAULT_PRICES[it.id];
      MATERIAL_INDEX[it.id].price = it.price;
    }
  }
}

function applyMdfPrices(mdf) {
  if (!mdf || typeof mdf !== "object") return;
  const out = {};
  for (const [t, p] of Object.entries(mdf)) {
    if (!(Number(t) > 0)) continue;
    const v = p == null || p === "" ? null : Number(p);
    out[String(Number(t))] = Number.isFinite(v) && v >= 0 ? v : null;
  }
  MDF_PRICES = out;
}

async function loadPrices() {
  try {
    const data = await GH.loadPrices();
    applyPrices(data.prices || {});
    applyMdfPrices(data.mdfM2);
    const g = state.view === "book" && document.querySelector(".mdf-group");
    if (g && !g.querySelector(":focus")) {
      const open = g.open, t = g.querySelector("#mdf-t").value;
      const l = g.querySelector("#mdf-l").value, w = g.querySelector("#mdf-w").value;
      g.outerHTML = mdfCardHtml();
      const g2 = document.querySelector(".mdf-group");
      g2.open = open;
      g2.querySelector("#mdf-t").value = t; g2.querySelector("#mdf-l").value = l; g2.querySelector("#mdf-w").value = w;
      bindMdf(g2);
      updateTotal();
    }
    if (state.view === "book" && !document.querySelector(".qty-control input:focus")) {
      document.querySelectorAll(".material-row[data-id]").forEach(row => {
        const it = MATERIAL_INDEX[row.dataset.id];
        const pr = row.querySelector(".price");
        if (it && pr) pr.textContent = `${formatCHF(it.price)} / Stk.`;
        const sub = row.querySelector(".sub");
        if (it && sub) sub.textContent = formatCHF((state.cart[it.id] || 0) * it.price);
      });
      updateTotal();
    }
  } catch (e) {
    console.warn("Preise konnten nicht geladen werden:", e);
  }
}

// ================= Admin =================
function renderAdmin() {
  if (!session.isAdmin) { switchView("book"); return; }
  document.getElementById("page-title").textContent = "Admin";
  const main = document.getElementById("main");
  main.innerHTML = `
    <div class="card">
      <h2>Daten exportieren</h2>
      <div class="btn-row" style="flex-direction:column">
        <button id="a-export-csv" class="btn block">Buchungsliste exportieren (Excel/CSV)</button>
        <button id="a-export-bookings" class="btn block">Buchungsliste exportieren (JSON)</button>
        <button id="a-export-audit" class="btn block">Audit-Log exportieren</button>
      </div>
    </div>
    <div class="card">
      <h2>Preise</h2>
      <p class="muted">Gilt für neue Buchungen. Bestehende Buchungen behalten ihren Preis.</p>
      ${MATERIALS.map(g => `
        <div class="price-group">
          <div class="price-group-title">${esc(g.group)}</div>
          ${g.items.map(it => `
            <label class="price-row">
              <span>${esc(it.label)}</span>
              <input type="number" inputmode="decimal" min="0" step="0.05" data-price="${esc(it.id)}" value="${it.price.toFixed(2)}" />
            </label>`).join("")}
        </div>`).join("")}
      <button id="a-save-prices" class="btn primary block" style="margin-top:12px">Preise speichern</button>
    </div>
    <div class="card">
      <h2>MDF-Preise</h2>
      <p class="muted">Preis pro m². Stückpreis = Fläche × m²-Preis; rechts der Preis für eine Platte 90 × 60 cm. Leer = nicht buchbar.</p>
      <div id="a-mdf"></div>
      <div class="mdf-add-row">
        <input id="a-mdf-new" type="number" inputmode="decimal" min="1" step="0.5" placeholder="Stärke (mm)" />
        <button id="a-mdf-add" type="button" class="btn">Stärke hinzufügen</button>
      </div>
      <button id="a-save-mdf" class="btn primary block" style="margin-top:12px">MDF-Preise speichern</button>
    </div>
    <div class="card">
      <h2>Login-QR-Codes</h2>
      <p class="muted">PDF mit den QR-Codes aller ${knownPeople().length} Studierenden (50 × 50 mm, Name unten rechts) oder einzeln bei Verlust.</p>
      <button id="a-qr-all" class="btn block">PDF alle Studierenden herunterladen</button>
      <label class="field" style="margin-top:12px"><span>Einzelner QR-Code – Person suchen</span><input id="a-qr-q" type="text" autocomplete="off" placeholder="Nach- oder Vorname" /></label>
      <div id="a-qr-sugg" class="sugg"></div>
    </div>
  `;
  adminMdf = { ...MDF_PRICES };
  renderAdminMdf();
  document.getElementById("a-mdf-add").onclick = () => {
    const inp = document.getElementById("a-mdf-new");
    const t = Number(String(inp.value).replace(",", "."));
    if (!(t > 0)) { toast("Ungültige Stärke", "error"); return; }
    collectAdminMdf();
    if (!(String(t) in adminMdf)) adminMdf[String(t)] = null;
    inp.value = "";
    renderAdminMdf();
  };
  document.getElementById("a-save-mdf").onclick = saveAdminPrices;
  document.getElementById("a-export-csv").onclick = () => exportBookingCsv();
  document.getElementById("a-qr-all").onclick = () => downloadQrPdf(knownPeople(), "login-qr-codes-alle");
  const qEl = document.getElementById("a-qr-q");
  const sEl = document.getElementById("a-qr-sugg");
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  qEl.oninput = () => {
    const q = norm(qEl.value);
    if (!q) { sEl.innerHTML = ""; return; }
    const hits = knownPeople().filter(p => {
      const words = `${norm(p.lastName)} ${norm(p.firstName)}`.split(/[\s-]+/);
      return q.split(/\s+/).every(part => words.some(w => w.startsWith(part))) || String(p.idPerson).startsWith(q);
    }).slice(0, 8);
    sEl.innerHTML = hits.length
      ? hits.map((p, i) => `<button type="button" class="sugg-item" data-i="${i}"><b>${esc(p.lastName)}, ${esc(p.firstName)}</b><span>PDF ↓ · ID ${esc(p.idPerson)}</span></button>`).join("")
      : `<div class="sugg-empty">Keine Person gefunden</div>`;
    sEl.querySelectorAll(".sugg-item").forEach(b => b.onclick = () => {
      const p = hits[+b.dataset.i];
      downloadQrPdf([p], `login-qr-${p.lastName}-${p.firstName}`);
    });
  };
  document.getElementById("a-export-bookings").onclick = () => exportBookingList();
  document.getElementById("a-export-audit").onclick = () => exportAuditLog();
  document.getElementById("a-save-prices").onclick = saveAdminPrices;
}

let adminMdf = {};
function collectAdminMdf() {
  document.querySelectorAll("[data-mdf]").forEach(inp => {
    const raw = String(inp.value).trim().replace(",", ".");
    adminMdf[inp.dataset.mdf] = raw === "" ? null : Number(raw);
  });
}
function renderAdminMdf() {
  const el = document.getElementById("a-mdf");
  if (!el) return;
  const ts = Object.keys(adminMdf).map(Number).sort((a, b) => a - b);
  el.innerHTML = ts.map(t => {
    const p = adminMdf[String(t)];
    return `<div class="price-row mdf-admin-row">
      <span>${t} mm</span>
      <span class="muted" data-m2="${t}">${p != null && Number.isFinite(p) ? `90×60: ${formatCHF(mdf90x60(p))}` : "–"}</span>
      <input type="number" inputmode="numeric" min="0" step="1" data-mdf="${t}" value="${p != null && Number.isFinite(p) ? p : ""}" placeholder="CHF / m²" />
      <button type="button" class="mdf-del" data-mdf-rm="${t}" aria-label="Stärke entfernen">✕</button>
    </div>`;
  }).join("") || `<p class="muted">Keine Stärken erfasst.</p>`;
  el.querySelectorAll("[data-mdf]").forEach(inp => inp.oninput = () => {
    const v = Number(String(inp.value).replace(",", "."));
    el.querySelector(`[data-m2="${inp.dataset.mdf}"]`).textContent =
      inp.value !== "" && Number.isFinite(v) && v >= 0 ? `90×60: ${formatCHF(mdf90x60(v))}` : "–";
  });
  el.querySelectorAll("[data-mdf-rm]").forEach(b => b.onclick = () => {
    collectAdminMdf();
    delete adminMdf[b.dataset.mdfRm];
    renderAdminMdf();
  });
}

async function saveAdminPrices() {
  collectAdminMdf();
  const mdf = {};
  for (const [t, p] of Object.entries(adminMdf)) {
    if (p != null && (!Number.isFinite(p) || p < 0)) { toast(`Ungültiger MDF-Preis (${t} mm)`, "error"); return; }
    mdf[t] = p == null ? null : Math.round(p); // ganze Franken
  }
  const prices = {};
  for (const inp of document.querySelectorAll("[data-price]")) {
    const v = Number(String(inp.value).replace(",", "."));
    if (!Number.isFinite(v) || v < 0) { toast("Ungültiger Preis", "error"); inp.focus(); return; }
    prices[inp.dataset.price] = Math.round(v * 100) / 100;
  }
  const btns = [document.getElementById("a-save-prices"), document.getElementById("a-save-mdf")];
  btns.forEach(b => b && (b.disabled = true));
  try {
    await GH.savePrices(prices, currentActor(), mdf);
    applyPrices(prices);
    applyMdfPrices(mdf);
    toast("Preise gespeichert", "success");
  } catch (e) {
    console.error(e);
    toast("Fehler: " + e.message, "error");
  } finally {
    btns.forEach(b => b && (b.disabled = false));
  }
}

// ---- Login-QR-Codes als PDF (nur Admin) ----
let jsPdfLoading = null;
function loadJsPdf() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  if (!jsPdfLoading) {
    jsPdfLoading = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "js/vendor/jspdf.umd.min.js";
      sc.onload = () => resolve(window.jspdf);
      sc.onerror = () => { jsPdfLoading = null; reject(new Error("PDF-Bibliothek konnte nicht geladen werden")); };
      document.head.appendChild(sc);
    });
  }
  return jsPdfLoading;
}

// gleicher Inhalt wie tools/make_qr_pdf.py
function loginQrPayload(p) {
  return JSON.stringify({ ma: 1, f: p.firstName, l: p.lastName, i: p.idPerson, e: p.email || "", k: p.jahreskurs || "" });
}

async function downloadQrPdf(people, fileBase) {
  if (!session.isAdmin) return;
  if (!people.length) { toast("Keine Personen", "error"); return; }
  try {
    const { jsPDF } = await loadJsPdf();
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    doc.setProperties({ title: "Materialausgabe – Login-QR-Codes" });
    const PW = 210, PH = 297, M = 15, COLS = 3, ROWS = 4, QR = 50;
    const cw = (PW - 2 * M) / COLS, ch = (PH - 2 * M) / ROWS;
    people.forEach((p, i) => {
      if (i && i % (COLS * ROWS) === 0) doc.addPage();
      const k = i % (COLS * ROWS), col = k % COLS, row = Math.floor(k / COLS);
      const x = M + col * cw, y = M + row * ch;
      doc.setDrawColor(204); doc.setLineWidth(0.1);
      doc.setLineDashPattern([0.7, 0.7], 0);
      doc.rect(x, y, cw, ch);
      doc.setLineDashPattern([], 0);
      const qr = qrcode(0, "M");
      qr.addData(loginQrPayload(p));
      qr.make();
      const n = qr.getModuleCount(), cell = QR / n;
      const qx = x + (cw - QR) / 2, qy = y + 6;
      doc.setFillColor(0, 0, 0);
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) doc.rect(qx + c * cell, qy + r * cell, cell + 0.01, cell + 0.01, "F");
      }
      const name = `${p.firstName} ${p.lastName}`;
      let fs = 10;
      doc.setFont("helvetica", "bold");
      while (fs > 6 && doc.getTextWidth(name) * fs / doc.getFontSize() > cw - 6) fs -= 0.5;
      doc.setFontSize(fs); doc.setTextColor(0);
      doc.text(name, qx + QR, qy + QR + 5.5, { align: "right", baseline: "alphabetic" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(102);
      doc.text(`ID ${p.idPerson}`, qx + QR, qy + QR + 9, { align: "right" });
    });
    doc.save(`${fileBase.replace(/[^\w\u00C0-\u017F-]+/g, "_")}.pdf`);
    toast(`${people.length} QR-Code${people.length > 1 ? "s" : ""} als PDF erstellt`, "success");
  } catch (e) {
    console.error(e);
    toast("PDF-Erstellung fehlgeschlagen: " + e.message, "error");
  }
}

// ================= QR-Login Session =================
const SESSION_MS = 180000; // 3 Minuten ohne Aktivität
const ADMIN_ID = "3388";
const session = {
  active: false,
  isAdmin: false,
  since: 0,
  expiresAt: 0,
  tick: null,
  busy: 0,               // laufende Server-Requests: währenddessen nicht abmelden/wechseln
  homeDeviceId: null,
};

// Server-Requests zählen, damit eine laufende Buchung nicht durch Timeout/Wechsel unterbrochen wird
["addBooking", "updateBooking", "deleteBooking", "addNote", "deleteNote", "loadAll", "savePrices"].forEach(fn => {
  const orig = GH[fn].bind(GH);
  GH[fn] = async (...args) => {
    session.busy++;
    try { return await orig(...args); }
    finally { session.busy--; }
  };
});

function samePerson(a, b) {
  return !!(a && b && a.idPerson === b.idPerson && a.firstName === b.firstName && a.lastName === b.lastName);
}

// Login bzw. Benutzerwechsel. Bei einem Wechsel bleiben Ansicht, Warenkorb und offene Dialoge erhalten.
function startSession(profile, isAdmin) {
  if (session.active && samePerson(state.profile, profile)) { bumpSession(); return; }
  const prev = session.active ? state.profile : null;
  session.active = true;
  if (!!isAdmin !== session.isAdmin || !prev) session.since = Date.now();
  session.isAdmin = !!isAdmin;
  session.homeDeviceId = session.homeDeviceId || state.deviceId;
  state.profile = profile;
  state.deviceId = "qr:" + profile.idPerson;
  const name = `${profile.firstName} ${profile.lastName}`.trim();
  document.getElementById("sp-name").textContent = name;
  show("session-pill", "flex");
  bumpSession();
  clearInterval(session.tick);
  session.tick = setInterval(sessionTick, 250);
  sessionTick();
  if (!prev) {
    state.cart = {};
    state.plates = [""];
    state.mdf = [];
    state.paymentType = "privat";
    state.searchListing = "";
    applyPaymentTheme(state.paymentType);
    showApp();
    switchView(session.isAdmin ? "admin" : "book");
    toast(`Eingeloggt als ${name}`, "success");
    return;
  }
  // Benutzerwechsel
  showApp();
  if (state.view === "admin" && !session.isAdmin) switchView("book");
  else if (state.view === "book") {
    const who = document.getElementById("who");
    if (who) who.textContent = `Eingeloggt als ${name}`;
  } else if (state.view === "list") renderListContent();
  else if (state.view === "edit") renderEdit();
  showSwitchBanner(`${prev.firstName} ${prev.lastName}`.trim(), name);
}

let switchBannerTimer;
function showSwitchBanner(from, to) {
  const el = document.getElementById("switch-banner");
  el.innerHTML = `Benutzer gewechselt: <s>${esc(from)}</s> → <b>${esc(to)}</b>`;
  show(el, "block");
  el.classList.remove("flash");
  void el.offsetWidth;
  el.classList.add("flash");
  const pill = document.getElementById("session-pill");
  pill.classList.remove("flash");
  void pill.offsetWidth;
  pill.classList.add("flash");
  clearTimeout(switchBannerTimer);
  switchBannerTimer = setTimeout(() => hide(el), 5000);
}

function bumpSession() {
  if (!session.active) return;
  session.expiresAt = Date.now() + SESSION_MS;
}

function sessionTick() {
  if (!session.active) return;
  if (session.isAdmin) { document.getElementById("sp-sec").textContent = ""; return; } // Admin: kein Timeout
  const remaining = session.expiresAt - Date.now();
  const sec = Math.max(0, Math.ceil(remaining / 1000));
  const pill = document.getElementById("session-pill");
  document.getElementById("sp-sec").textContent = sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : `${sec} s`;
  pill.classList.toggle("warn", sec <= 10);
  if (remaining <= 0) {
    if (session.busy > 0) return; // warten bis Speichern abgeschlossen ist
    endSession("timeout");
  }
}

function endSession(reason) {
  if (!session.active) return;
  session.active = false;
  session.isAdmin = false;
  try { localStorage.removeItem(LS_ADMIN); } catch {}
  clearInterval(session.tick);
  session.tick = null;
  closeModal();
  state.profile = null;
  state.deviceId = session.homeDeviceId;
  state.cart = {};
  state.plates = [""];
  state.mdf = [];
  state.paymentType = "privat";
  state.searchListing = "";
  state.searchPerson = "";
  hide("session-pill");
  hide("switch-banner");
  renderHome();
  refreshBookings();
  toast(reason === "timeout" ? "Automatisch abgemeldet" : reason === "admin" ? "Admin abgemeldet" : "Abgemeldet");
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// QR-Inhalt → Profil. Unterstützt:
//  - Admin: {"ma":1,"admin":"<Schlüssel>"} (SHA-256 muss APP_CONFIG.adminKeyHash entsprechen)
//  - JSON {"ma":1,"f","l","i","e","k"} (PDF aus tools/make_qr_pdf.py)
//  - nur ID-Person → Daten aus der letzten Buchung dieser Person
async function parseLoginQr(text) {
  const raw = String(text || "").trim();
  let obj = null;
  if (raw.startsWith("{")) { try { obj = JSON.parse(raw); } catch {} }
  if (obj && obj.admin) {
    const expected = (typeof APP_CONFIG !== "undefined" && APP_CONFIG.adminKeyHash) || "";
    if (expected && (await sha256Hex(String(obj.admin))) === expected) {
      return { profile: { firstName: "Admin", lastName: "", idPerson: ADMIN_ID, email: "", jahreskurs: "" }, isAdmin: true, adminKey: String(obj.admin) };
    }
    return { error: "Admin-QR-Code ungültig" };
  }
  let profile = null;
  if (obj) {
    const get = (a, b) => String(obj[a] ?? obj[b] ?? "").trim();
    profile = { firstName: get("f", "firstName"), lastName: get("l", "lastName"), idPerson: get("i", "idPerson"),
      email: get("e", "email"), jahreskurs: get("k", "jahreskurs") };
  } else if (/^[A-Za-z0-9._-]{1,40}$/.test(raw)) {
    profile = { idPerson: raw };
  }
  if (!profile || !profile.idPerson) return { error: "QR-Code nicht erkannt" };
  if (profile.idPerson === ADMIN_ID) return { error: "QR-Code nicht erkannt" };
  if (!profile.firstName || !profile.lastName) {
    const last = state.bookings
      .filter(b => String(b.idPerson || "").trim() === profile.idPerson)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (!last) return { error: `ID ${profile.idPerson} unbekannt` };
    profile = {
      firstName: profile.firstName || last.firstName || "",
      lastName: profile.lastName || last.lastName || "",
      idPerson: profile.idPerson,
      email: profile.email || last.email || "",
      jahreskurs: profile.jahreskurs || last.jahreskurs || "",
    };
  }
  return { profile };
}

// ================= Kamera-Scanner (läuft dauerhaft, prüft jede Sekunde) =================
const LS_CAM = "ma.scannerFacing.v1";
const SCAN_INTERVAL_MS = 1000;
const SCAN_HOLD_MS = 2500;
const LS_ADMIN = "ma.adminKey.v1";
const ADMIN_TOGGLE_GUARD_MS = 5000;
const scanner = { stream: null, timer: null, detector: null, canvas: null, lastErr: 0, decoding: false, error: "", lastText: "", lastSeenAt: 0 };

async function startScanner() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    scanner.error = "Kamera wird von diesem Browser nicht unterstützt (HTTPS nötig).";
    updateCamUi();
    return;
  }
  if (!scanner.detector && "BarcodeDetector" in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes("qr_code")) scanner.detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    } catch {}
  }
  await startCamera();
}

async function startCamera() {
  stopCameraStream();
  const facing = localStorage.getItem(LS_CAM) || "user";
  const video = document.getElementById("cam-video");
  try {
    scanner.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    console.error(e);
    scanner.error = "Kein Kamerazugriff. Bitte Kamera-Berechtigung erlauben.";
    updateCamUi();
    return;
  }
  scanner.error = "";
  video.srcObject = scanner.stream;
  video.classList.toggle("mirrored", facing === "user");
  try { await video.play(); } catch {}
  // Stream bricht ab (z.B. Kamera getrennt) → neu verbinden
  scanner.stream.getVideoTracks().forEach(t => t.addEventListener("ended", () => setTimeout(startCamera, 2000)));
  updateCamUi();
  clearInterval(scanner.timer);
  scanner.timer = setInterval(scanOnce, SCAN_INTERVAL_MS);
}

function updateCamUi() {
  const ok = !!scanner.stream && !scanner.error;
  const btn = document.getElementById("cam-start");
  if (btn) btn.hidden = ok;
  const hint = document.getElementById("cam-hint");
  if (hint) hint.textContent = scanner.error || "Zum Einloggen deinen persönlichen QR-Code vor die Kamera halten.";
}

function switchScannerCamera() {
  const cur = localStorage.getItem(LS_CAM) || "user";
  localStorage.setItem(LS_CAM, cur === "user" ? "environment" : "user");
  startCamera();
}

function stopCameraStream() {
  clearInterval(scanner.timer);
  scanner.timer = null;
  if (scanner.stream) scanner.stream.getTracks().forEach(t => t.stop());
  scanner.stream = null;
  const video = document.getElementById("cam-video");
  if (video) video.srcObject = null;
}

async function decodeFrame(video) {
  if (scanner.detector) {
    const codes = await scanner.detector.detect(video);
    return codes.length ? codes[0].rawValue : null;
  }
  if (typeof jsQR !== "function") return null;
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) return null;
  const scale = Math.min(1, 800 / Math.max(w, h));
  const cw = Math.round(w * scale), ch = Math.round(h * scale);
  if (!scanner.canvas) scanner.canvas = document.createElement("canvas");
  const c = scanner.canvas;
  c.width = cw; c.height = ch;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, cw, ch);
  const img = ctx.getImageData(0, 0, cw, ch);
  const res = jsQR(img.data, cw, ch, { inversionAttempts: "attemptBoth" });
  return res ? res.data : null;
}

async function scanOnce() {
  const video = document.getElementById("cam-video");
  if (scanner.decoding || !scanner.stream || document.hidden || video.readyState < 2) return;
  if (session.busy > 0) return; // während Speichern keinen Wechsel
  scanner.decoding = true;
  try {
    const text = await decodeFrame(video);
    const now = Date.now();
    if (text) {
      // Derselbe Code, der ununterbrochen vor der Kamera bleibt, zählt nur einmal
      const held = text === scanner.lastText && now - scanner.lastSeenAt < SCAN_HOLD_MS;
      scanner.lastText = text;
      scanner.lastSeenAt = now;
      if (!held) await handleScan(text);
    }
  } catch (e) {
    console.warn(e);
  } finally {
    scanner.decoding = false;
  }
}

async function handleScan(text) {
  const { profile, isAdmin, adminKey, error } = await parseLoginQr(text);
  if (profile) {
    if (isAdmin) {
      // Admin-QR-Code schaltet um: einloggen bzw. erneut zeigen = abmelden
      if (session.active && session.isAdmin) {
        // kurz nach Login/Neustart nicht gleich wieder abmelden (Code noch vor der Kamera)
        if (Date.now() - session.since > ADMIN_TOGGLE_GUARD_MS) endSession("admin");
        return;
      }
      try { localStorage.setItem(LS_ADMIN, adminKey); } catch {}
    } else if (session.active && session.isAdmin) {
      // Studenten-Code meldet Admin ab (keine automatische Wieder-Anmeldung) und loggt den Studenten ein
      try { localStorage.removeItem(LS_ADMIN); } catch {}
    }
    const isNew = !session.active || !samePerson(state.profile, profile);
    if (isNew && navigator.vibrate) try { navigator.vibrate(80); } catch {}
    startSession(profile, isAdmin);
    return;
  }
  const now = Date.now();
  if (now - scanner.lastErr > 3000) {
    scanner.lastErr = now;
    toast(error, "error");
  }
}

// Admin bleibt über Neustarts eingeloggt: gespeicherten Schlüssel beim Start erneut prüfen
window.switchScannerCamera = () => switchScannerCamera();

async function restoreAdminSession() {
  let key = null;
  try { key = localStorage.getItem(LS_ADMIN); } catch {}
  if (!key) return;
  const { profile, isAdmin } = await parseLoginQr(JSON.stringify({ ma: 1, admin: key }));
  if (profile && isAdmin) startSession(profile, true);
  else try { localStorage.removeItem(LS_ADMIN); } catch {}
}
