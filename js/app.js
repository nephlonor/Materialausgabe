// State
const state = {
  profile: null,        // { firstName, lastName, idPerson, email, jahreskurs }
  deviceId: null,       // automatisch generierte ID pro Browser
  view: "book",         // home | book | list | edit
  cart: {},             // { materialId: qty }
  plates: [""],         // Platten Zuschnitte (Freitext-Liste)
  paymentType: "privat",// "privat" | "institut"
  bookings: [],         // alle Buchungen vom Server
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
      <input type="text" data-plate-input="${idPrefix}-${i}" value="${esc(text)}" placeholder="z.B. MDF 10mm, 100x60 cm" />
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
  lastGuest: "ma.lastGuest.v1",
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
  loadLocal();
  ensureDeviceId();
  applyPaymentTheme(state.paymentType);
  showInstallBanner();
  document.getElementById("settings-btn").addEventListener("click", openSettings);
  document.getElementById("sp-logout").addEventListener("click", () => endSession("manual"));
  document.getElementById("scanner-cancel").addEventListener("click", stopScanner);
  document.getElementById("scanner-switch").addEventListener("click", switchScannerCamera);
  ["pointerdown", "keydown", "input", "wheel", "touchstart", "scroll"].forEach(ev =>
    document.addEventListener(ev, bumpSession, { capture: true, passive: true }));
  setInterval(() => {
    if (state.view === "home" && !session.active) refreshBookings();
  }, 60000);
  document.querySelectorAll(".tab").forEach(t => {
    t.addEventListener("click", () => switchView(t.dataset.view));
  });
  if (!state.profile) {
    renderHome();
    refreshBookings();
  } else {
    showApp();
    renderCurrentView();
    refreshBookings();
  }
});

function loadLocal() {
  try {
    const p = localStorage.getItem(LS.profile);
    if (p) state.profile = JSON.parse(p);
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

function ensureDeviceId() {
  if (state.deviceId) return;
  const id = (crypto.randomUUID && crypto.randomUUID()) ||
    (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  localStorage.setItem(LS.deviceId, id);
  state.deviceId = id;
}

function saveProfile(p) {
  state.profile = p;
  localStorage.setItem(LS.profile, JSON.stringify(p));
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

// ================= Profile =================
function renderProfile(initial) {
  const main = document.getElementById("main");
  const p = state.profile || {};
  document.getElementById("page-title").textContent = initial ? "Willkommen" : "Profil";
  main.innerHTML = `
    <div class="card">
      <h2>${initial ? "Studenten-Daten" : "Profil bearbeiten"}</h2>
      <p class="muted">Diese Angaben werden mit jeder Buchung gespeichert.</p>
      <label class="field"><span>Vorname *</span><input id="f-first" type="text" value="${esc(p.firstName || "")}" autocomplete="given-name" /></label>
      <label class="field"><span>Nachname *</span><input id="f-last" type="text" value="${esc(p.lastName || "")}" autocomplete="family-name" /></label>
      <label class="field"><span>ID-Person *</span><input id="f-id" type="text" value="${esc(p.idPerson || "")}" inputmode="numeric" /></label>
      <label class="field"><span>E-Mail *</span><input id="f-email" type="email" value="${esc(p.email || "")}" autocomplete="email" /></label>
      <label class="field"><span>Jahreskurs *</span><input id="f-kurs" type="text" value="${esc(p.jahreskurs || "")}" placeholder="z.B. JK2 2025/26" /></label>
      <button id="save-profile" class="btn primary block">Speichern</button>
      ${state.profile ? "" : `<button id="profile-back" class="btn ghost block" style="margin-top:8px">Zurück zur Übersicht</button>`}
    </div>
  `;
  const backBtn = document.getElementById("profile-back");
  if (backBtn) backBtn.onclick = () => renderHome();
  document.getElementById("save-profile").onclick = () => {
    const data = {
      firstName: val("f-first"),
      lastName: val("f-last"),
      idPerson: val("f-id"),
      email: val("f-email"),
      jahreskurs: val("f-kurs"),
    };
    for (const k of Object.keys(data)) {
      if (!data[k]) { toast("Bitte alle Felder ausfüllen", "error"); return; }
    }
    if (!/^\S+@\S+\.\S+$/.test(data.email)) { toast("Ungültige E-Mail", "error"); return; }
    saveProfile(data);
    toast("Profil gespeichert", "success");
    showApp();
    switchView("book");
    refreshBookings();
  };
}

// ================= Settings =================
async function openSettings() {
  const wrap = document.createElement("div");
  const exportBtns = hasFullAccess() ? `
      <button id="s-export-bookings" class="btn block">Buchungsliste export</button>
      <button id="s-export-audit" class="btn block">Audit-Log exportieren</button>` : "";
  if (session.active) {
    wrap.innerHTML = `
      <p class="muted" style="margin-top:0">Eingeloggt via QR-Code als <b>${esc(state.profile.firstName)} ${esc(state.profile.lastName)}</b>. Nach 30 Sekunden ohne Aktivität wirst du automatisch abgemeldet.</p>
      <div class="btn-row" style="flex-direction:column">
        <button id="s-qr" class="btn block">Mein Login-QR-Code</button>${exportBtns}
        <button id="s-session-logout" class="btn danger block">Abmelden</button>
      </div>
    `;
    wrap.querySelector("#s-qr").onclick = () => showLoginQr();
    wrap.querySelector("#s-session-logout").onclick = () => endSession("manual");
    const eb = wrap.querySelector("#s-export-bookings");
    if (eb) eb.onclick = () => { exportBookingList(); };
    const ea = wrap.querySelector("#s-export-audit");
    if (ea) ea.onclick = () => { exportAuditLog(); };
    await modal({ title: "Einstellungen", body: wrap, okText: "Schliessen", cancelText: "Abbrechen" });
    return;
  }
  const qrBtn = state.profile ? `
      <button id="s-qr" class="btn block">Mein Login-QR-Code</button>` : "";
  wrap.innerHTML = `
    <p class="muted" style="margin-top:0">Dein Gerät hat eine automatisch erzeugte ID. Buchungen von diesem Gerät kannst du bearbeiten.</p>
    <div class="hint">Geräte-ID: <code>${esc(state.deviceId || "—")}</code></div>
    <div class="btn-row" style="flex-direction:column">
      <button id="s-edit-profile" class="btn block">${state.profile ? "Profil bearbeiten" : "Profil auf diesem Gerät speichern"}</button>${qrBtn}${exportBtns}
      <button id="s-logout" class="btn danger block">Gerät zurücksetzen und mit neuer ID verknüpfen</button>
    </div>
    <p class="muted" style="font-size:12px;margin:8px 0 0">Bereits erfasste Buchungen bleiben erhalten, können jedoch nicht mehr angepasst werden.</p>
  `;
  wrap.querySelector("#s-edit-profile").onclick = () => {
    closeModal();
    renderProfile(!state.profile);
  };
  const sQr = wrap.querySelector("#s-qr");
  if (sQr) sQr.onclick = () => showLoginQr();
  const exportBookingsBtn = wrap.querySelector("#s-export-bookings");
  if (exportBookingsBtn) exportBookingsBtn.onclick = () => { exportBookingList(); };
  const exportAuditBtn = wrap.querySelector("#s-export-audit");
  if (exportAuditBtn) exportAuditBtn.onclick = () => { exportAuditLog(); };
  wrap.querySelector("#s-logout").onclick = async () => {
    if (confirm("Gerät zurücksetzen und mit neuer ID verknüpfen? Bereits erfasste Buchungen bleiben erhalten, können jedoch nicht mehr angepasst werden.")) {
      localStorage.removeItem(LS.profile);
      localStorage.removeItem(LS.deviceId);
      state.profile = null;
      state.deviceId = null;
      closeModal();
      renderHome();
      refreshBookings();
    }
  };
  await modal({
    title: "Einstellungen",
    body: wrap,
    okText: "Schliessen",
    cancelText: "Abbrechen",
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
      <h2>Eingeloggt als ${esc(state.profile.firstName)} ${esc(state.profile.lastName)}</h2>
      <p class="muted">Wähle Materialien und Mengen. Mehrfachauswahl möglich.</p>
    </div>
    ${warnHtml}
    ${groupsHtml}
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

function cartTotal() {
  let t = 0;
  for (const [id, q] of Object.entries(state.cart)) {
    if (MATERIAL_INDEX[id]) t += q * MATERIAL_INDEX[id].price;
  }
  return t;
}
function cartItemCount() {
  return Object.values(state.cart).reduce((a, b) => a + b, 0);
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
  let prefill = {};
  if (!session.active) try {
    const raw = localStorage.getItem(LS.lastGuest);
    if (raw) prefill = JSON.parse(raw) || {};
  } catch {}
  const wrap = document.createElement("div");
  wrap.innerHTML = `
    <p class="muted" style="margin-top:0">Daten des Gastes eingeben. Nach der Bestätigung kann die Buchung nur noch von der angegebenen Person angepasst werden, sofern ID-Person korrekt angegeben wird.</p>
    <label class="field"><span>Vorname *</span><input id="g-first" type="text" autocomplete="off" value="${esc(prefill.firstName || "")}" /></label>
    <label class="field"><span>Nachname *</span><input id="g-last" type="text" autocomplete="off" value="${esc(prefill.lastName || "")}" /></label>
    <label class="field"><span>ID-Person *</span><input id="g-id" type="text" inputmode="numeric" autocomplete="off" value="${esc(prefill.idPerson || "")}" /></label>
    <label class="field"><span>E-Mail *</span><input id="g-email" type="email" autocomplete="off" value="${esc(prefill.email || "")}" /></label>
    <label class="field"><span>Jahreskurs *</span><input id="g-kurs" type="text" autocomplete="off" value="${esc(prefill.jahreskurs || "")}" /></label>
  `;
  const guest = {};
  const ok = await modal({
    title: "Gastbuchung – Daten",
    body: wrap,
    okText: "Weiter",
    onOk: (root) => {
      const data = {
        firstName: root.querySelector("#g-first").value.trim(),
        lastName: root.querySelector("#g-last").value.trim(),
        idPerson: root.querySelector("#g-id").value.trim(),
        email: root.querySelector("#g-email").value.trim(),
        jahreskurs: root.querySelector("#g-kurs").value.trim(),
      };
      for (const k of Object.keys(data)) {
        if (!data[k]) { toast("Bitte alle Felder ausfüllen", "error"); return false; }
      }
      if (!/^\S+@\S+\.\S+$/.test(data.email)) { toast("Ungültige E-Mail", "error"); return false; }
      Object.assign(guest, data);
    },
  });
  if (!ok) return;

  const items = Object.entries(state.cart)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => ({
      materialId: id,
      label: MATERIAL_INDEX[id].label,
      group: MATERIAL_INDEX[id].group,
      unitPrice: MATERIAL_INDEX[id].price,
      qty: q,
    }));
  const total = cartTotal();
  let guestPaymentType = state.paymentType;
  const confirmWrap = document.createElement("div");
  confirmWrap.innerHTML = `
    <p class="muted" style="margin-top:0">Gast: <b>${esc(guest.firstName)} ${esc(guest.lastName)}</b> · ID ${esc(guest.idPerson)} · ${esc(guest.jahreskurs)}</p>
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
    <p class="muted" style="font-size:12px; margin-top:10px">Gastbuchungen können nach Bestätigung nicht mehr bearbeitet werden.</p>`;
  bindPaymentToggle(confirmWrap, (pt) => { guestPaymentType = pt; });
  const confirmed = await modal({ title: "Gastbuchung bestätigen", body: confirmWrap, okText: "Buchen" });
  if (!confirmed) return;

  const booking = {
    id: newId(),
    deviceId: "guest",
    guest: true,
    createdAt: new Date().toISOString(),
    ...guest,
    paymentType: guestPaymentType,
    items,
    plates,
    total,
    notes: [],
  };
  try {
    await GH.addBooking(booking, currentActor());
    if (!session.active) try { localStorage.setItem(LS.lastGuest, JSON.stringify(guest)); } catch {}
    toast("Gastbuchung gespeichert", "success");
    state.cart = {};
    state.plates = [""];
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
  const items = Object.entries(state.cart)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => ({
      materialId: id,
      label: MATERIAL_INDEX[id].label,
      group: MATERIAL_INDEX[id].group,
      unitPrice: MATERIAL_INDEX[id].price,
      qty: q,
    }));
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
    b.paymentType, b.guest ? "gast gastbuchung" : "",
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
              <td><div class="pp-name pp-name-clickable">${esc(g.name)}</div><div class="pp-id">${String(g.idPerson).trim() === "3388" ? "" : `ID ${esc(g.idPerson)} · `}${g.count} Buchung${g.count === 1 ? "" : "en"}</div></td>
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
  return !!(state.profile && String(state.profile.idPerson).trim() === "3388");
}

function isOwnBooking(b) {
  if (!b) return false;
  if (hasFullAccess()) return true;
  if (b.deviceId && b.deviceId === state.deviceId) return true;
  if (state.profile && state.profile.idPerson && b.idPerson === state.profile.idPerson) return true;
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
      <div class="meta">${esc(b.jahreskurs)}${String(b.idPerson ?? "").trim() === "3388" ? "" : ` · ID ${esc(b.idPerson)}`}</div>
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
      <p class="muted">Nur Buchungen von diesem Gerät können angepasst werden. Sortiert nach Datum.</p>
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
      <button id="scan-btn" class="btn primary block">QR-Code scannen zum Einloggen</button>
      <button id="manual-profile-btn" class="link-btn" type="button">Ohne QR-Code: Profil auf diesem Gerät speichern</button>
    </div>
    ${listSearchHtml()}
    <div id="list" class="booking-list"></div>
  `;
  document.getElementById("scan-btn").onclick = openScanner;
  document.getElementById("manual-profile-btn").onclick = () => renderProfile(true);
  bindListSearch();
  renderListContent();
}

// ================= QR-Login Session =================
const SESSION_MS = 30000;
const session = {
  active: false,
  expiresAt: 0,
  tick: null,
  busy: 0,               // laufende Server-Requests: währenddessen nicht abmelden
  homeDeviceId: null,    // Geräte-ID des Kiosk-Geräts, wird nach Logout wiederhergestellt
};

// Server-Requests zählen, damit eine laufende Buchung nicht durch den Timeout abgebrochen wird
["addBooking", "updateBooking", "deleteBooking", "addNote", "deleteNote", "loadAll"].forEach(fn => {
  const orig = GH[fn].bind(GH);
  GH[fn] = async (...args) => {
    session.busy++;
    try { return await orig(...args); }
    finally { session.busy--; }
  };
});

function startSession(profile) {
  if (state.profile && !session.active) return; // Gerät hat bereits ein festes Profil
  session.active = true;
  session.homeDeviceId = session.homeDeviceId || state.deviceId;
  state.profile = profile;
  // Eigene Geräte-ID pro Person, damit Kiosk-Buchungen nicht von anderen Personen bearbeitbar sind
  state.deviceId = "qr:" + profile.idPerson;
  state.cart = {};
  state.plates = [""];
  state.paymentType = "privat";
  state.searchListing = "";
  applyPaymentTheme(state.paymentType);
  showApp();
  switchView("book");
  show("session-pill", "flex");
  document.getElementById("sp-name").textContent = `${profile.firstName} ${profile.lastName}`;
  bumpSession();
  clearInterval(session.tick);
  session.tick = setInterval(sessionTick, 250);
  sessionTick();
  toast(`Eingeloggt als ${profile.firstName} ${profile.lastName}`, "success");
}

function bumpSession() {
  if (!session.active) return;
  session.expiresAt = Date.now() + SESSION_MS;
}

function sessionTick() {
  if (!session.active) return;
  const remaining = session.expiresAt - Date.now();
  const sec = Math.max(0, Math.ceil(remaining / 1000));
  const pill = document.getElementById("session-pill");
  document.getElementById("sp-sec").textContent = `${sec} s`;
  pill.classList.toggle("warn", sec <= 10);
  if (remaining <= 0) {
    if (session.busy > 0) return; // warten bis Speichern abgeschlossen ist
    endSession("timeout");
  }
}

function endSession(reason) {
  if (!session.active) return;
  session.active = false;
  clearInterval(session.tick);
  session.tick = null;
  closeModal();
  state.profile = null;
  state.deviceId = session.homeDeviceId;
  state.cart = {};
  state.plates = [""];
  state.paymentType = "privat";
  state.searchListing = "";
  state.searchPerson = "";
  hide("session-pill");
  renderHome();
  refreshBookings();
  toast(reason === "timeout" ? "Automatisch abgemeldet" : "Abgemeldet");
}

// QR-Inhalt → Profil. Unterstützt:
//  - JSON {"ma":1,"f","l","i","e","k"} (vom Button "Mein Login-QR-Code") oder mit Langnamen
//  - URL mit denselben Parametern
//  - nur ID-Person → Daten aus der letzten Buchung dieser Person
function parseLoginQr(text) {
  const raw = String(text || "").trim();
  const pick = (get) => ({
    firstName: (get("f") || get("firstName") || "").trim(),
    lastName: (get("l") || get("lastName") || "").trim(),
    idPerson: String(get("i") || get("idPerson") || "").trim(),
    email: (get("e") || get("email") || "").trim(),
    jahreskurs: (get("k") || get("jahreskurs") || "").trim(),
  });
  let profile = null;
  if (raw.startsWith("{")) {
    try { const o = JSON.parse(raw); profile = pick(k => o[k]); } catch {}
  } else if (/^https?:\/\//i.test(raw)) {
    try { const u = new URL(raw); profile = pick(k => u.searchParams.get(k)); } catch {}
  } else if (/^[A-Za-z0-9._-]{1,40}$/.test(raw)) {
    profile = { idPerson: raw };
  }
  if (!profile || !profile.idPerson) return { error: "QR-Code nicht erkannt" };
  if (!profile.firstName || !profile.lastName) {
    const last = state.bookings
      .filter(b => String(b.idPerson || "").trim() === profile.idPerson)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (!last) return { error: `ID ${profile.idPerson} unbekannt – bitte Login-QR-Code aus dem Profil verwenden` };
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

function loginQrPayload(p) {
  return JSON.stringify({ ma: 1, f: p.firstName, l: p.lastName, i: p.idPerson, e: p.email, k: p.jahreskurs });
}

function showLoginQr() {
  const p = state.profile;
  if (!p) return;
  const qr = qrcode(0, "M");
  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  qr.addData(loginQrPayload(p), "Byte");
  qr.make();
  const wrap = document.createElement("div");
  wrap.innerHTML = `
    <p class="muted" style="margin-top:0">Diesen Code an der Materialausgabe vor die Kamera halten, um dich einzuloggen. Screenshot machen oder ausdrucken.</p>
    <div class="qr-box">${qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>
    <p class="muted" style="text-align:center; margin-bottom:0">${esc(p.firstName)} ${esc(p.lastName)} · ID ${esc(p.idPerson)}</p>
  `;
  modal({ title: "Mein Login-QR-Code", body: wrap, okText: "Schliessen", cancelText: "Zurück" });
}

// ================= Kamera-Scanner =================
const LS_CAM = "ma.scannerFacing.v1";
const scanner = { stream: null, raf: null, detector: null, canvas: null, lastErr: 0, running: false };

async function openScanner() {
  if (scanner.running) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast("Kamera wird von diesem Browser nicht unterstützt", "error");
    return;
  }
  scanner.running = true;
  show("scanner", "flex");
  setScannerStatus("Kamera wird gestartet …");
  // Buchungen laden, damit Codes mit nur ID-Person aufgelöst werden können
  if (!state.bookings.length) refreshBookings();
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
  const video = document.getElementById("scanner-video");
  try {
    scanner.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    console.error(e);
    setScannerStatus("Kein Kamerazugriff. Bitte Kamera-Berechtigung erlauben.");
    return;
  }
  if (!scanner.running) { stopCameraStream(); return; }
  video.srcObject = scanner.stream;
  video.classList.toggle("mirrored", facing === "user");
  try { await video.play(); } catch {}
  setScannerStatus("QR-Code in den Rahmen halten");
  scanLoop();
}

function switchScannerCamera() {
  const cur = localStorage.getItem(LS_CAM) || "user";
  localStorage.setItem(LS_CAM, cur === "user" ? "environment" : "user");
  if (scanner.running) startCamera();
}

function setScannerStatus(t) {
  const el = document.getElementById("scanner-status");
  if (el) el.textContent = t;
}

function stopCameraStream() {
  cancelAnimationFrame(scanner.raf);
  scanner.raf = null;
  if (scanner.stream) scanner.stream.getTracks().forEach(t => t.stop());
  scanner.stream = null;
  const video = document.getElementById("scanner-video");
  if (video) video.srcObject = null;
}

function stopScanner() {
  scanner.running = false;
  stopCameraStream();
  hide("scanner");
}

async function decodeFrame(video) {
  if (scanner.detector) {
    const codes = await scanner.detector.detect(video);
    return codes.length ? codes[0].rawValue : null;
  }
  if (typeof jsQR !== "function") return null;
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) return null;
  const scale = Math.min(1, 640 / Math.max(w, h));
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

function scanLoop() {
  const video = document.getElementById("scanner-video");
  let lastRun = 0;
  let decoding = false;
  const step = async (ts) => {
    if (!scanner.running || !scanner.stream) return;
    scanner.raf = requestAnimationFrame(step);
    if (decoding || ts - lastRun < 150 || video.readyState < 2) return;
    lastRun = ts;
    decoding = true;
    try {
      const text = await decodeFrame(video);
      if (text && scanner.running) handleScan(text);
    } catch (e) {
      console.warn(e);
    } finally {
      decoding = false;
    }
  };
  scanner.raf = requestAnimationFrame(step);
}

function handleScan(text) {
  const { profile, error } = parseLoginQr(text);
  if (profile) {
    if (navigator.vibrate) try { navigator.vibrate(80); } catch {}
    stopScanner();
    startSession(profile);
    return;
  }
  const now = Date.now();
  if (now - scanner.lastErr > 2000) {
    scanner.lastErr = now;
    setScannerStatus(error);
    toast(error, "error");
  }
}
