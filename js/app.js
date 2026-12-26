/* =========================================================================
   YashFin OS — Main Application UI
   - NO inline entry form on Home (opens cleanly from "+" bottom sheet/modal)
   - Full mobile access to Accounts & Tips/Reminders
   - Appearance Mode (Light / Dark / System) × 5 Color Palettes
   - Face ID / Touch ID (WebAuthn) + PIN fallback + Alt+Tab Grace Lock
   - Fixed Forward Search + separate green Money In / red Money Out + Bulk Delete
   ========================================================================= */

(() => {
  "use strict";

  const PALETTES = [
    { id: "ivory", name: "Classic Ivory", bar: "linear-gradient(135deg,#faf7f2 45%,#7c3f2c 46%)" },
    { id: "emerald", name: "Emerald Mint", bar: "linear-gradient(135deg,#e5f3ec 45%,#059669 46%)" },
    { id: "indigo", name: "Royal Indigo", bar: "linear-gradient(135deg,#e0e7ff 45%,#4f46e5 46%)" },
    { id: "terracotta", name: "Terracotta", bar: "linear-gradient(135deg,#ffedd5 45%,#c2410c 46%)" },
    { id: "cobalt", name: "Ocean Cobalt", bar: "linear-gradient(135deg,#e0f2fe 45%,#0284c7 46%)" }
  ];
  const CAT_COLORS = ["#7c3f2c", "#059669", "#0284c7", "#d97706", "#db2777", "#6366f1", "#0d9488", "#ea580c", "#64748b"];
  const NAV = [
    { id: "home", label: "Home", icon: "🏠" },
    { id: "entries", label: "Entries", icon: "📒" },
    { id: "ledger", label: "Rec / Pay", icon: "🤝" },
    { id: "accounts", label: "Accounts", icon: "🏦" },
    { id: "tips", label: "Tips & Alerts", icon: "💡" },
    { id: "settings", label: "Settings", icon: "⚙️" }
  ];

  const state = {
    data: null, c: null, view: "home",
    hasVault: false, savedMobile: "",
    ledgerTab: "receivable",
    search: "", typeFilter: "all", accFilter: "all",
    selectedIds: new Set(),
    idleTimer: null, hiddenAt: null
  };

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const inr = (n) => `${Number(n) < 0 ? "-" : ""}₹${Math.abs(Math.round(Number(n) || 0)).toLocaleString("en-IN")}`;
  const uid = (p) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const fmtDate = (s) => { const d = YFEngine.parseDate(s); return d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—"; };
  const cats = () => state.data?.categories?.length ? state.data.categories : YFEngine.DEFAULT_CATS;

  const sysDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function applyTheme(modePref, palettePref) {
    const mode = modePref || state.data?.settings?.mode || localStorage.getItem("yf_mode") || "system";
    const palette = palettePref || state.data?.settings?.palette || localStorage.getItem("yf_palette") || "ivory";
    const resolved = mode === "system" ? (sysDarkQuery.matches ? "dark" : "light") : mode;
    document.documentElement.setAttribute("data-mode", resolved);
    document.documentElement.setAttribute("data-palette", palette);
    localStorage.setItem("yf_mode", mode);
    localStorage.setItem("yf_palette", palette);
    const metaCol = getComputedStyle(document.documentElement).getPropertyValue("--meta").trim();
    if (metaCol) $("meta-theme-color").setAttribute("content", metaCol);
    const icon = mode === "dark" ? "🌙" : (mode === "light" ? "☀️" : "◐");
    $("top-mode-btn").textContent = icon;
    $("top-mode-btn").title = `Appearance: ${mode} (tap to cycle)`;
  }

  function emptyData() {
    return {
      accounts: [
        { id: "acc_bank", name: "Main Bank", type: "bank", openingBalance: 0, archived: false },
        { id: "acc_cash", name: "Cash Wallet", type: "cash", openingBalance: 0, archived: false }
      ],
      transactions: [], ledgerItems: [], categories: [...YFEngine.DEFAULT_CATS],
      settings: { mode: "system", palette: "ivory", graceMin: 5, idleMin: 15, strictHide: false, savingBuffer: 1500, backendUrl: "" },
      updatedAt: new Date().toISOString()
    };
  }

  function sampleData() {
    const now = new Date();
    const rel = (d) => YFEngine.dateISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - d));
    const fwd = (d) => YFEngine.dateISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d));
    return {
      accounts: [
        { id: "acc_bank", name: "HDFC Bank", type: "bank", openingBalance: 16500, archived: false },
        { id: "acc_cash", name: "Cash Wallet", type: "cash", openingBalance: 2400, archived: false }
      ],
      transactions: [
        { id: "t1", date: rel(20), type: "in", amount: 14000, accountId: "acc_bank", category: "Pocket Money", note: "Monthly family transfer" },
        { id: "t2", date: rel(9), type: "in", amount: 3500, accountId: "acc_bank", category: "Pocket Money", note: "Tutoring side cash" },
        { id: "t3", date: rel(2), type: "out", amount: 420, accountId: "acc_bank", category: "Food", note: "Zomato lunch" },
        { id: "t4", date: rel(4), type: "out", amount: 680, accountId: "acc_bank", category: "Groceries", note: "Blinkit weekly" },
        { id: "t5", date: rel(5), type: "out", amount: 180, accountId: "acc_cash", category: "Travel", note: "Auto & metro" },
        { id: "t6", date: rel(7), type: "out", amount: 1200, accountId: "acc_bank", category: "College", note: "Books & notes" },
        { id: "t7", date: rel(11), type: "out", amount: 399, accountId: "acc_bank", category: "Bills", note: "Jio mobile recharge" },
        { id: "t8", date: rel(14), type: "out", amount: 1450, accountId: "acc_bank", category: "Shopping", note: "Study lamp" },
        { id: "t9", date: rel(15), type: "transfer", amount: 1500, accountId: "acc_bank", toAccountId: "acc_cash", category: "Other", note: "ATM cash withdraw" },
        { id: "t10", date: rel(34), type: "out", amount: 3100, accountId: "acc_bank", category: "Food", note: "Last month mess & food" },
        { id: "t11", date: rel(36), type: "in", amount: 12000, accountId: "acc_bank", category: "Pocket Money", note: "Last month allowance" }
      ],
      ledgerItems: [
        { id: "l1", kind: "receivable", name: "Rohan", amount: 1800, settledAmount: 500, date: rel(12), dueDate: rel(2), note: "Trip lunch split", settled: false },
        { id: "l2", kind: "receivable", name: "Priya", amount: 950, settledAmount: 0, date: rel(4), dueDate: fwd(5), note: "Books split", settled: false },
        { id: "l3", kind: "payable", name: "Aarav", amount: 600, settledAmount: 0, date: rel(9), dueDate: fwd(1), note: "Cab split", settled: false }
      ],
      categories: [...YFEngine.DEFAULT_CATS],
      settings: { mode: localStorage.getItem("yf_mode") || "system", palette: localStorage.getItem("yf_palette") || "ivory", graceMin: 5, idleMin: 15, strictHide: false, savingBuffer: 1500, backendUrl: "" },
      updatedAt: new Date().toISOString()
    };
  }

  function toast(msg, type = "info", ms = 3200) {
    const el = document.createElement("div"); el.className = `toast ${type}`; el.textContent = msg;
    $("toast-stack").appendChild(el); setTimeout(() => el.remove(), ms);
  }
  async function persist() {
    if (!state.data || !YFVault.isUnlocked()) return;
    try { await YFVault.save(state.data); } catch (e) { toast(`Save error: ${e.message}`, "err"); }
  }
  function closeModal() { $("modal-root").innerHTML = ""; }
  function openModal(title, body, foot = "", onMount, size = "") {
    $("modal-root").innerHTML = `<div class="modal-bg" id="mbg"><div class="modal ${size}" role="dialog" aria-modal="true"><div class="modal-head"><h3 class="modal-title">${esc(title)}</h3><button class="btn btn-ghost btn-icon" id="mx" aria-label="Close">✕</button></div><div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ""}</div></div>`;
    $("mx").onclick = closeModal;
    $("mbg").addEventListener("mousedown", (e) => { if (e.target.id === "mbg") closeModal(); });
    if (onMount) onMount($("modal-root"), closeModal);
  }
  function download(content, name, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a"); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function copyText(txt, msg = "Copied!") {
    navigator.clipboard?.writeText(txt).then(() => toast(msg, "ok"), () => toast("Could not copy.", "warn"));
  }

  /* ---- AUTH, LOCK & FACE ID / TOUCH ID ---- */
  async function showLock(forceSetup = false) {
    clearTimeout(state.idleTimer); state.idleTimer = null; state.hiddenAt = null;
    closeModal(); state.selectedIds.clear(); state.data = null; state.c = null;
    state.hasVault = forceSetup ? false : await YFVault.hasVault();
    const meta = forceSetup ? null : await YFVault.getMeta();
    state.savedMobile = meta?.mobile || "";

    $("app-shell").classList.add("hidden");
    $("lock-screen").classList.remove("hidden");
    $("auth-err").classList.add("hidden");
    $("auth-pin").value = ""; $("auth-pin2").value = "";

    const isNew = !state.hasVault;
    $("lock-title").textContent = "YashFin OS";
    $("lock-subtitle").textContent = isNew ? "Set your Mobile ID & 4–6 digit PIN to start." : "Unlock with PIN or Face ID / Touch ID.";
    $("saved-chip").classList.toggle("hidden", isNew);
    $("saved-mobile-txt").textContent = state.savedMobile;
    $("f-mobile").classList.toggle("hidden", !isNew);
    $("f-pin2").classList.toggle("hidden", !isNew);
    $("l-pin").textContent = isNew ? "Create PIN (4–6 digits)" : "Your PIN";
    $("auth-go").textContent = isNew ? "Start YashFin OS" : "Unlock";
    $("auth-forgot").classList.toggle("hidden", isNew);
    $("auth-sample").classList.toggle("hidden", !isNew);

    const hasBio = !isNew && (await YFVault.hasBiometric()) && YFVault.bioEnvironmentStatus().ok;
    $("auth-bio").classList.toggle("hidden", !hasBio);
    setTimeout(() => (isNew ? $("auth-mobile") : $("auth-pin")).focus(), 60);
  }
  function lockNow() { YFVault.lock(); showLock(false); toast("Locked.", "info"); }
  function resetIdle() {
    clearTimeout(state.idleTimer);
    if (!state.data) return;
    const min = Number(state.data.settings?.idleMin ?? 15);
    if (min > 0) state.idleTimer = setTimeout(lockNow, min * 60000);
  }
  async function onUnlock(data, mobile) {
    state.data = data; state.savedMobile = mobile || state.savedMobile;
    if (data.settings?.backendUrl) localStorage.setItem("yf_backend_url", data.settings.backendUrl);
    applyTheme(data.settings?.mode, data.settings?.palette);
    $("side-mobile").textContent = `ID: ${state.savedMobile}`;
    $("lock-screen").classList.add("hidden");
    $("app-shell").classList.remove("hidden");
    resetIdle(); render();
  }
  function showRecovery(code) {
    openModal("Save Your Recovery Code", `
      <div class="banner warn" style="margin:0;"><span class="fs-sm">Save this code safely — it lets you reset your PIN offline without losing data.</span></div>
      <div class="code-box" style="text-align:center;font-size:18px;letter-spacing:.08em;">${esc(code)}</div>`,
      `<button class="btn" id="rc-cp">Copy</button><button class="btn btn-primary" id="rc-ok">Saved</button>`,
      (r, close) => { r.querySelector("#rc-cp").onclick = () => copyText(code); r.querySelector("#rc-ok").onclick = close; });
  }
  function openForgotModal() {
    openModal("Forgot PIN?", `
      <div class="fs-xs muted">Reset offline using your one-time <b>Recovery Code</b> (no fake client-side SMS OTP).</div>
      <div class="field"><label>Recovery Code</label><input id="fp-c" class="input" placeholder="YF-XXXX-XXXX-XXXX" /></div>
      <div class="field"><label>New PIN (4–6 digits)</label><input id="fp-p" type="password" inputmode="numeric" maxlength="6" class="input pin-input" /></div>`,
      `<button class="btn" id="fp-no">Cancel</button><button class="btn btn-primary" id="fp-go">Reset PIN</button>`,
      (r, close) => {
        r.querySelector("#fp-no").onclick = close;
        r.querySelector("#fp-go").onclick = async () => {
          try {
            const res = await YFVault.resetWithRecovery(r.querySelector("#fp-c").value, r.querySelector("#fp-p").value);
            close(); await onUnlock(res.data, state.savedMobile); showRecovery(res.newRecoveryCode);
            toast("PIN reset!", "ok");
          } catch (e) { toast(e.message, "err"); }
        };
      });
  }
  function openLogoutModal() {
    openModal("Lock or Logout", `
      <div class="tip" style="cursor:pointer;" id="lo-1"><div class="tip-ico">🔒</div><div><div class="fw-700">Lock (Keep encrypted data)</div><div class="fs-xs muted">Shows PIN / Face ID screen; your data stays safe on this device.</div></div></div>
      <div class="tip" style="cursor:pointer;" id="lo-2"><div class="tip-ico">🗑️</div><div><div class="fw-700 text-out">Logout &amp; Clear Device</div><div class="fs-xs muted">Wipes ALL local data from this browser.</div></div></div>`,
      `<button class="btn" id="lo-no">Cancel</button>`,
      (r, close) => {
        r.querySelector("#lo-no").onclick = close;
        r.querySelector("#lo-1").onclick = () => { close(); lockNow(); };
        r.querySelector("#lo-2").onclick = async () => {
          if (!confirm("Permanently wipe all local data?")) return;
          close(); await YFVault.wipe(); showLock(true); toast("Device cleared.", "info");
        };
      });
  }

  /* ---- QUICK ENTRY BOTTOM SHEET / MODAL (Triggered ONLY by "+") ---- */
  function openQuickAddModal(defaultType = "out") {
    const accs = state.c.activeAccounts;
    openModal("Add Entry", `
      <div class="tabs w-full" style="display:grid;grid-template-columns:repeat(3,1fr);" id="qa-tabs">
        <button type="button" class="tab-btn ${defaultType === "out" ? "active" : ""}" data-qt="out">Money Out</button>
        <button type="button" class="tab-btn ${defaultType === "in" ? "active" : ""}" data-qt="in">Money In</button>
        <button type="button" class="tab-btn ${defaultType === "transfer" ? "active" : ""}" data-qt="transfer">Transfer</button>
      </div>
      <div class="tabs w-full" style="display:grid;grid-template-columns:repeat(2,1fr);" id="qa-tabs2">
        <button type="button" class="tab-btn ${defaultType === "receivable" ? "active" : ""}" data-qt="receivable">Receivable</button>
        <button type="button" class="tab-btn ${defaultType === "payable" ? "active" : ""}" data-qt="payable">Payable</button>
      </div>
      <div class="field"><label for="qa-amt">Amount (₹)</label><input id="qa-amt" type="number" inputmode="decimal" step="0.01" min="0.01" class="input tabular fw-700" placeholder="0" /></div>
      <div class="row-2">
        <div class="field"><label for="qa-date">Date</label><input id="qa-date" type="date" class="input" value="${YFEngine.todayISO()}" />
          <div class="chip-row">
            <button type="button" class="chip" data-dchip="${YFEngine.todayISO()}">Today</button>
            <button type="button" class="chip" data-dchip="${YFEngine.yesterdayISO()}">Yesterday</button>
          </div>
        </div>
        <div class="field" id="qa-acc-wrap"><label for="qa-acc" id="qa-acc-lbl">Account</label><select id="qa-acc" class="select">${accs.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></div>
      </div>
      <div class="field hidden" id="qa-to-wrap"><label for="qa-to">To Account</label><select id="qa-to" class="select">${accs.map((a, i) => `<option value="${a.id}" ${i === 1 ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></div>
      <div class="field" id="qa-cat-wrap"><label for="qa-cat">Category</label><select id="qa-cat" class="select">${cats().map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select></div>
      <div class="field"><label for="qa-note" id="qa-note-lbl">Note</label><input id="qa-note" class="input" placeholder="e.g. Lunch, auto, pocket money" /></div>`,
      `<button class="btn" id="qa-cancel">Cancel</button><button class="btn btn-primary btn-lg" id="qa-save">Save Entry</button>`,
      (r, close) => {
        let curType = defaultType;
        const syncUI = () => {
          r.querySelectorAll("[data-qt]").forEach((b) => b.classList.toggle("active", b.dataset.qt === curType));
          const isParty = curType === "receivable" || curType === "payable";
          const isXfer = curType === "transfer";
          r.querySelector("#qa-acc-wrap").classList.toggle("hidden", isParty);
          r.querySelector("#qa-to-wrap").classList.toggle("hidden", !isXfer);
          r.querySelector("#qa-cat-wrap").classList.toggle("hidden", isXfer || isParty);
          r.querySelector("#qa-acc-lbl").textContent = isXfer ? "From Account" : "Account";
          r.querySelector("#qa-note-lbl").textContent = isParty ? "Person Name" : "Note";
          r.querySelector("#qa-note").placeholder = isParty ? "e.g. Rohan" : "e.g. Lunch, auto, pocket money";
        };
        syncUI();
        r.querySelectorAll("[data-qt]").forEach((b) => b.onclick = () => { curType = b.dataset.qt; syncUI(); });
        r.querySelectorAll("[data-dchip]").forEach((ch) => ch.onclick = () => { r.querySelector("#qa-date").value = ch.dataset.dchip; });
        r.querySelector("#qa-cancel").onclick = close;
        setTimeout(() => r.querySelector("#qa-amt")?.focus(), 80);

        r.querySelector("#qa-save").onclick = async () => {
          const amount = Number(r.querySelector("#qa-amt").value);
          if (!amount || amount <= 0) { toast("Enter a valid amount.", "warn"); return; }
          const date = r.querySelector("#qa-date").value || YFEngine.todayISO();
          const note = r.querySelector("#qa-note").value.trim();
          if (curType === "receivable" || curType === "payable") {
            state.data.ledgerItems.push({ id: uid("l"), kind: curType, name: note || "Person", amount, settledAmount: 0, date, dueDate: "", note: "", settled: false });
          } else {
            const accountId = r.querySelector("#qa-acc").value;
            const toAccountId = curType === "transfer" ? r.querySelector("#qa-to").value : "";
            if (curType === "transfer" && accountId === toAccountId) { toast("Pick two different accounts.", "warn"); return; }
            state.data.transactions.unshift({
              id: uid("t"), date, type: curType, amount, accountId, toAccountId,
              category: curType === "transfer" ? "Other" : r.querySelector("#qa-cat").value,
              note: note || (curType === "transfer" ? "Transfer" : r.querySelector("#qa-cat").value)
            });
          }
          await persist(); close(); render(); toast("Saved!", "ok");
        };
      });
  }

  /* ---- CHARTS ---- */
  function renderDonut(map) {
    const entries = [...map.entries()].sort((a, b) => b[1] - a[1]);
    if (!entries.length) return `<div class="empty">No Money Out this month.</div>`;
    const total = entries.reduce((s, e) => s + e[1], 0), r = 56, cx = 78, cy = 78, circ = 2 * Math.PI * r;
    let off = 0, slices = "";
    entries.forEach(([cat, val], i) => {
      const dash = (val / total) * circ, col = CAT_COLORS[i % CAT_COLORS.length];
      slices += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="20" stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cy})" data-tip="${esc(`<b>${cat}</b><br/>${inr(val)} (${Math.round(val / total * 100)}%)`)}" style="cursor:pointer;"/>`;
      off += dash;
    });
    return `<div class="flex items-center gap-3 flex-wrap">
      <svg viewBox="0 0 156 156" width="144" height="144" style="flex-shrink:0;"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="20"/>${slices}<text x="${cx}" y="${cy - 3}" text-anchor="middle" fill="var(--muted)" font-size="10">Out</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="800">${esc(inr(total))}</text></svg>
      <div class="flex-col gap-1" style="flex:1;min-width:120px;">${entries.slice(0, 6).map(([cat, val], i) => `<div class="flex justify-between fs-sm"><span><span class="dot" style="background:${CAT_COLORS[i % CAT_COLORS.length]}"></span>${esc(cat)}</span><b class="tabular">${inr(val)}</b></div>`).join("")}</div>
    </div>`;
  }
  function renderTrend(series) {
    const maxV = Math.max(1000, ...series.flatMap((d) => [d.in, d.out])) * 1.15;
    const slot = 320 / series.length;
    const bars = series.map((d, i) => {
      const x = 36 + i * slot, ih = Math.round((d.in / maxV) * 105), oh = Math.round((d.out / maxV) * 105);
      return `<g data-tip="${esc(`<b>${d.ym}</b><br/>In: ${inr(d.in)}<br/>Out: ${inr(d.out)}`)}"><rect x="${x}" y="${122 - ih}" width="16" height="${Math.max(2, ih)}" rx="4" fill="var(--green)"/><rect x="${x + 19}" y="${122 - oh}" width="16" height="${Math.max(2, oh)}" rx="4" fill="var(--red)"/><text x="${x + 17}" y="140" text-anchor="middle" fill="var(--muted)" font-size="11">${d.ym.slice(5)}</text></g>`;
    }).join("");
    return `<svg viewBox="0 0 380 150" width="100%" height="150">${bars}</svg><div class="flex gap-3 fs-xs muted"><span><span class="dot" style="background:var(--green)"></span>Money In</span><span><span class="dot" style="background:var(--red)"></span>Money Out</span></div>`;
  }

  /* ---- VIEWS ---- */
  function viewHome() {
    const c = state.c, rem = c.reminders[0];
    return `
      <!-- Quick mobile access to Accounts & Tips (never hidden on iPhone!) -->
      <div class="quick-links">
        <button class="qlink" data-go="accounts"><span>🏦 Accounts</span><span class="fs-xs muted">${c.activeAccounts.length}</span></button>
        <button class="qlink" data-go="tips"><span>💡 Tips &amp; Alerts</span><span class="badge ${c.reminders.length ? "badge-warn" : "badge-neutral"}">${c.reminders.length}</span></button>
      </div>
      ${rem ? `<div class="banner warn"><span><b>⏰ ${esc(rem.title)}</b></span><button class="btn btn-sm" data-go="tips">View (${c.reminders.length})</button></div>` : ""}
      <div class="tile-grid">
        <div class="tile accent"><div class="tile-label">Money in Hand</div><div class="tile-val">${inr(c.moneyInHand)}</div><div class="tile-sub">Bank + Cash</div></div>
        <div class="tile"><div class="tile-label">Safe to Spend Today</div><div class="tile-val text-in">${inr(c.safeToday)}</div><div class="tile-sub">${c.daysLeft} days left</div></div>
        <div class="tile"><div class="tile-label">Money In (Month)</div><div class="tile-val text-in">↓ ${inr(c.monthIn)}</div><div class="tile-sub">This month</div></div>
        <div class="tile"><div class="tile-label">Money Out (Month)</div><div class="tile-val text-out">↑ ${inr(c.monthOut)}</div><div class="tile-sub">This month</div></div>
        <div class="tile" style="cursor:pointer;" data-go="ledger"><div class="tile-label">Receivables</div><div class="tile-val text-xfer">${inr(c.recOpen)}</div><div class="tile-sub">${c.recOpenCount} pending</div></div>
        <div class="tile" style="cursor:pointer;" data-go="ledger"><div class="tile-label">Payables</div><div class="tile-val text-warn">${inr(c.payOpen)}</div><div class="tile-sub">${c.payOpenCount} pending</div></div>
      </div>
      <div class="grid-2 mt-3">
        <div class="card"><div class="card-head"><h3 class="card-title">Spending by Category</h3></div><div class="card-body">${renderDonut(c.catMap)}</div></div>
        <div class="card"><div class="card-head"><h3 class="card-title">Money In vs. Money Out</h3></div><div class="card-body">${renderTrend(c.trend)}</div></div>
      </div>
      <div class="card mt-3">
        <div class="card-head"><h3 class="card-title">Smart Tips</h3><button class="btn btn-sm" data-go="tips">All Tips</button></div>
        <div class="card-body flex-col gap-2">
          ${c.tips.slice(0, 2).map((t) => `<div class="tip"><div class="tip-ico">${t.icon}</div><div><div class="fw-700 fs-sm">${esc(t.title)}</div><div class="fs-xs text-2">${esc(t.text)}</div></div></div>`).join("") || `<div class="empty">Tap <b>+</b> to add your first entry!</div>`}
        </div>
      </div>`;
  }

  function filteredEntries() {
    const q = state.search.trim().toLowerCase(), tp = state.typeFilter, af = state.accFilter;
    return [...state.data.transactions].sort((a, b) => (b.date || "").localeCompare(a.date || "")).filter((t) => {
      if (tp !== "all" && t.type !== tp) return false;
      if (af !== "all" && t.accountId !== af && t.toAccountId !== af) return false;
      if (!q) return true;
      const a1 = state.c.accMap.get(t.accountId)?.name || "", a2 = state.c.accMap.get(t.toAccountId)?.name || "";
      return `${t.note || ""} ${t.category || ""} ${t.type} ${a1} ${a2} ${t.date || ""} ${fmtDate(t.date)} ${t.amount} ${inr(t.amount)}`.toLowerCase().includes(q);
    });
  }

  function entriesTableHTML() {
    const rows = filteredEntries();
    if (!rows.length) return `<div class="empty">No matching entries.<button class="btn btn-sm" id="e-clear">Clear Filters</button></div>`;
    let sumIn = 0, sumOut = 0, sumXfer = 0;
    const visIds = rows.map((r) => r.id);
    const allSel = visIds.length > 0 && visIds.every((id) => state.selectedIds.has(id));
    const selCount = state.selectedIds.size;

    const body = rows.map((t) => {
      const a = Number(t.amount) || 0, acc = state.c.accMap.get(t.accountId)?.name || "—", to = state.c.accMap.get(t.toAccountId)?.name || "";
      let inC = `<span class="amt-dash">—</span>`, outC = `<span class="amt-dash">—</span>`, badge = "badge-neutral", lbl = t.type;
      if (t.type === "in" || t.type === "rec_settle") { sumIn += a; inC = `<span class="amt-in">↓ ${inr(a)}</span>`; badge = "badge-in"; lbl = t.type === "in" ? "Money In" : "Rec. Settled"; }
      else if (t.type === "transfer") { sumXfer += a; outC = `<span class="badge badge-xfer">⇄ ${inr(a)}</span>`; badge = "badge-xfer"; lbl = "Transfer"; }
      else { sumOut += a; outC = `<span class="amt-out">↑ ${inr(a)}</span>`; badge = "badge-out"; lbl = t.type === "out" ? "Money Out" : "Pay. Settled"; }
      return `<tr style="${state.selectedIds.has(t.id) ? "background:var(--primary-soft);" : ""}">
        <td style="width:34px;"><input type="checkbox" data-sel="${t.id}" ${state.selectedIds.has(t.id) ? "checked" : ""} /></td>
        <td class="fs-xs muted" style="white-space:nowrap;">${fmtDate(t.date)}</td>
        <td data-edit="${t.id}" style="cursor:pointer;" title="Tap to edit"><div class="fw-600">${esc(t.note || t.category)}</div><div class="fs-xs muted">${esc(t.category || "")}</div></td>
        <td><span class="badge ${badge}">${lbl}</span></td>
        <td class="fs-xs">${esc(to ? `${acc} → ${to}` : acc)}</td>
        <td class="text-right">${inC}</td>
        <td class="text-right">${outC}</td>
        <td class="text-right" style="white-space:nowrap;">
          <button class="btn btn-ghost btn-sm" data-edit="${t.id}" title="Edit entry" aria-label="Edit">✎</button>
          <button class="btn btn-ghost btn-sm text-out" data-del="${t.id}" title="Delete entry" aria-label="Delete">✕</button>
        </td>
      </tr>`;
    }).join("");

    return `${selCount ? `<div class="banner out" style="margin:0;border-radius:0;border:0;border-bottom:1px solid var(--border);"><span><b>${selCount}</b> selected</span><div class="flex gap-2"><button class="btn btn-sm" id="btn-sel-clear">Clear</button><button class="btn btn-out btn-sm" id="btn-bulk-del">Delete (${selCount})</button></div></div>` : ""}
    <div class="table-wrap"><table>
      <thead><tr><th style="width:34px;"><input type="checkbox" id="sel-all" ${allSel ? "checked" : ""} /></th><th>Date</th><th>Note</th><th>Type</th><th>Account</th><th class="text-right" style="color:var(--green);">Money In</th><th class="text-right" style="color:var(--red);">Money Out</th><th></th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td colspan="5">Totals (${rows.length}${sumXfer ? ` · Transfers: <span class="amt-xfer">${inr(sumXfer)}</span>` : ""})</td><td class="text-right amt-in">↓ ${inr(sumIn)}</td><td class="text-right amt-out">↑ ${inr(sumOut)}</td><td></td></tr></tfoot>
    </table></div>`;
  }

  function viewEntries() {
    return `
      <div class="card mb-2"><div class="card-body flex gap-2 flex-wrap items-center">
        <input class="input" id="e-search" placeholder="Search note, category, amount..." value="${esc(state.search)}" style="flex:1;min-width:190px;" />
        <select class="select" id="e-type" style="width:auto;">
          <option value="all" ${state.typeFilter === "all" ? "selected" : ""}>All Types</option>
          <option value="in" ${state.typeFilter === "in" ? "selected" : ""}>Money In</option>
          <option value="out" ${state.typeFilter === "out" ? "selected" : ""}>Money Out</option>
          <option value="transfer" ${state.typeFilter === "transfer" ? "selected" : ""}>Transfers</option>
        </select>
        <select class="select" id="e-acc" style="width:auto;">
          <option value="all">All Accounts</option>
          ${state.data.accounts.map((a) => `<option value="${a.id}" ${state.accFilter === a.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
        </select>
        <button class="btn btn-sm" id="e-reset">Reset</button>
        <button class="btn btn-sm" id="e-bulk">Bulk SMS / CSV</button>
        <button class="btn btn-sm" id="e-csv">CSV</button>
      </div></div>
      <div class="card" id="entries-zone">${entriesTableHTML()}</div>`;
  }

  function viewLedger() {
    const tab = state.ledgerTab, list = (state.data.ledgerItems || []).filter((x) => x.kind === tab).sort((a, b) => Number(a.settled) - Number(b.settled));
    return `
      <div class="tile-grid mb-3">
        <div class="tile"><div class="tile-label">Receivables (Owed to Me)</div><div class="tile-val text-xfer">${inr(state.c.recOpen)}</div><div class="tile-sub">${state.c.recOpenCount} pending</div></div>
        <div class="tile"><div class="tile-label">Payables (I Owe Others)</div><div class="tile-val text-warn">${inr(state.c.payOpen)}</div><div class="tile-sub">${state.c.payOpenCount} pending</div></div>
      </div>
      <div class="flex justify-between items-center flex-wrap gap-2 mb-2">
        <div class="tabs"><button class="tab-btn ${tab === "receivable" ? "active" : ""}" data-lt="receivable">Receivables</button><button class="tab-btn ${tab === "payable" ? "active" : ""}" data-lt="payable">Payables</button></div>
        <button class="btn btn-primary btn-sm" id="l-add">+ Add ${tab === "receivable" ? "Receivable" : "Payable"}</button>
      </div>
      <div class="card"><div class="table-wrap">${list.length ? `<table>
        <thead><tr><th>Person</th><th>Note</th><th>Date</th><th class="text-right">Remaining</th><th class="text-right">Actions</th></tr></thead>
        <tbody>${list.map((x) => {
          const rem = Math.max(0, Number(x.amount) - Number(x.settledAmount || 0));
          const age = x.date ? YFEngine.daysBetween(YFEngine.parseDate(x.date), new Date()) : 0;
          return `<tr>
            <td class="fw-700">${esc(x.name)} ${x.settled ? `<span class="badge badge-in">Settled</span>` : (age >= 7 ? `<span class="badge badge-warn">${age}d</span>` : "")}</td>
            <td class="fs-sm muted">${esc(x.note || "—")}</td>
            <td class="fs-xs muted">${fmtDate(x.date)}</td>
            <td class="text-right tabular fw-700">${inr(x.settled ? x.amount : rem)}</td>
            <td class="text-right" style="white-space:nowrap;">
              ${!x.settled && tab === "receivable" ? `<button class="btn btn-sm" data-wa="${x.id}">Remind</button>` : ""}
              ${!x.settled ? `<button class="btn btn-in btn-sm" data-stl="${x.id}">Settle</button>` : ""}
              <button class="btn btn-ghost btn-sm text-out" data-dl="${x.id}">✕</button>
            </td>
          </tr>`;
        }).join("")}</tbody></table>` : `<div class="empty">Nothing here yet!</div>`}</div></div>`;
  }

  function viewAccounts() {
    return `
      <div class="flex justify-between items-center mb-3 flex-wrap gap-2">
        <span class="badge badge-xfer" style="font-size:13px;padding:6px 12px;">Total Money in Hand: <b>${inr(state.c.moneyInHand)}</b></span>
        <button class="btn btn-primary btn-sm" id="a-add">+ Add Bank / Cash</button>
      </div>
      <div class="grid-3">${state.c.activeAccounts.map((a) => `
        <div class="card"><div class="card-body flex-col gap-2">
          <div class="flex justify-between items-center"><span class="fw-700">${esc(a.name)}</span><span class="badge badge-neutral">${esc(a.type)}</span></div>
          <div class="tile-val ${a.balance < 0 ? "text-out" : ""}">${inr(a.balance)}</div>
          <div class="fs-xs muted">${a.txCount} transaction(s)</div>
          <div class="flex gap-2 mt-1"><button class="btn btn-sm" data-ae="${a.id}">Edit</button><button class="btn btn-out btn-sm" data-ar="${a.id}">Delete / Archive</button></div>
        </div></div>`).join("")}
      </div>
      ${state.c.archivedAccounts.length ? `<h3 class="card-title mt-3 mb-2">Archived (${state.c.archivedAccounts.length})</h3><div class="card"><div class="card-body">${state.c.archivedAccounts.map((a) => `<div class="flex justify-between items-center" style="padding:6px 0;"><span><b>${esc(a.name)}</b> <span class="fs-xs muted">${inr(a.balance)}</span></span><button class="btn btn-sm" data-au="${a.id}">Restore</button></div>`).join("")}</div></div>` : ""}`;
  }

  function viewTips() {
    return `
      <h3 class="card-title mb-2">Reminders (${state.c.reminders.length})</h3>
      <div class="flex-col gap-2 mb-3">${state.c.reminders.map((r) => `
        <div class="banner warn" style="margin:0;"><span><b>${esc(r.title)}</b>${r.note ? ` · ${esc(r.note)}` : ""}</span>
          <div class="flex gap-2">${r.kind === "receivable" ? `<button class="btn btn-sm" data-wa="${r.id}">Copy Reminder</button>` : ""}<button class="btn btn-in btn-sm" data-stl="${r.id}">Settle</button></div>
        </div>`).join("") || `<div class="card"><div class="empty">No overdue Receivables or Payables! 🎉</div></div>`}
      </div>
      <h3 class="card-title mb-2">Smart Tips (${state.c.tips.length})</h3>
      <div class="flex-col gap-2">${state.c.tips.map((t) => `<div class="tip"><div class="tip-ico">${t.icon}</div><div><div class="fw-700">${esc(t.title)}</div><div class="fs-sm text-2">${esc(t.text)}</div></div></div>`).join("") || `<div class="card"><div class="empty">Add more entries to unlock tips.</div></div>`}</div>`;
  }

  function viewSettings() {
    const s = state.data.settings || {}, curMode = s.mode || "system", curPal = s.palette || "ivory";
    const bioEnv = YFVault.bioEnvironmentStatus();
    return `
      <div class="quick-links">
        <button class="qlink" data-go="accounts"><span>🏦 Accounts</span><span class="fs-xs muted">${state.c.activeAccounts.length}</span></button>
        <button class="qlink" data-go="tips"><span>💡 Tips &amp; Alerts</span><span class="badge ${state.c.reminders.length ? "badge-warn" : "badge-neutral"}">${state.c.reminders.length}</span></button>
      </div>
      <div class="card mb-3"><div class="card-head"><h3 class="card-title">Appearance &amp; Color Palette</h3></div><div class="card-body flex-col gap-3">
        <div class="field"><label>Mode</label>
          <div class="mode-grid">
            ${[["light","☀️ Light"],["dark","🌙 Dark"],["system","◐ System"]].map(([id, lbl]) => `<button class="btn btn-sm ${curMode === id ? "btn-primary" : ""}" data-md="${id}">${lbl}</button>`).join("")}
          </div>
        </div>
        <div class="field"><label>Color Preset</label>
          <div class="pal-grid">${PALETTES.map((p) => `<button class="pal-card ${curPal === p.id ? "active" : ""}" data-pl="${p.id}"><div class="pal-bar" style="background:${p.bar}"></div><div class="fw-700 fs-xs">${p.name}</div></button>`).join("")}</div>
        </div>
      </div></div>
      <div class="grid-2">
        <div class="card"><div class="card-head"><h3 class="card-title">Security &amp; Face ID / Touch ID</h3></div><div class="card-body flex-col gap-2">
          ${bioEnv.ok
            ? `<div class="flex gap-2 flex-wrap"><button class="btn btn-primary btn-sm" id="s-bio-on">Enable Face ID / Touch ID</button><button class="btn btn-sm" id="s-bio-off">Disable</button></div>`
            : `<div class="banner warn" style="margin:0;"><span class="fs-xs">${esc(bioEnv.reason)}</span></div>`}
          <div class="row-2 mt-1">
            <div class="field"><label>Alt+Tab Grace</label><select class="select" id="s-grace">${[[0,"Instant"],[2,"2 min"],[5,"5 min"],[10,"10 min"]].map(([v,l]) => `<option value="${v}" ${Number(s.graceMin ?? 5) === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
            <div class="field"><label>Idle Lock</label><select class="select" id="s-idle">${[[5,"5 min"],[15,"15 min"],[30,"30 min"],[0,"Never"]].map(([v,l]) => `<option value="${v}" ${Number(s.idleMin ?? 15) === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
          </div>
          <div class="field"><label>Safety Buffer (₹)</label><input id="s-buf" type="number" class="input" value="${esc(s.savingBuffer ?? 1500)}" /></div>
          <div class="field"><label>Categories (comma separated)</label><input id="s-cats" class="input" value="${esc(cats().join(", "))}" /></div>
          <div class="flex gap-2 flex-wrap mt-1">
            <button class="btn btn-sm" id="s-health">Run Health Check</button>
            <button class="btn btn-sm" id="s-test-sms">Test SMS Parser (6 Cases)</button>
          </div>
          <div id="s-diag-box"></div>
        </div></div>
        <div class="card"><div class="card-head"><h3 class="card-title">Backup &amp; iPhone ↔ Laptop Sync</h3></div><div class="card-body flex-col gap-2">
          <div class="field"><label>Optional Sync Server URL</label><input id="s-url" class="input" placeholder="http://localhost:8000" value="${esc(s.backendUrl || "")}" /></div>
          <div class="flex gap-2 flex-wrap"><button class="btn btn-primary btn-sm" id="s-push">↑ Push Sync</button><button class="btn btn-sm" id="s-pull">↓ Pull Sync</button></div>
          <hr style="border:0;border-top:1px solid var(--border);margin:4px 0;" />
          <div class="flex gap-2 flex-wrap">
            <button class="btn btn-sm" id="s-exp">JSON Backup</button>
            <button class="btn btn-sm" id="s-imp">Restore JSON</button>
            <button class="btn btn-sm" id="s-csv">Export CSV</button>
            <button class="btn btn-out btn-sm" id="s-lo">Logout / Clear</button>
          </div>
        </div></div>
      </div>`;
  }

  /* ---- RENDER & BIND ---- */
  function go(v) { state.view = v; render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function render() {
    if (!state.data) return;
    state.c = YFEngine.compute(state.data);
    $("side-nav").innerHTML = NAV.map((n) => `<button class="nav-btn ${state.view === n.id ? "active" : ""}" data-nav="${n.id}"><span>${n.icon}</span><span>${n.label}</span>${n.id === "tips" && state.c.reminders.length ? `<span class="nav-pill">${state.c.reminders.length}</span>` : ""}</button>`).join("");
    $("side-nav").querySelectorAll("[data-nav]").forEach((b) => b.onclick = () => go(b.dataset.nav));
    document.querySelectorAll("#bottom-nav .bnav-btn").forEach((b) => {
      const v = b.dataset.view;
      b.classList.toggle("active", v === state.view || (v === "settings" && (state.view === "accounts" || state.view === "tips")));
    });
    $("page-title").textContent = NAV.find((x) => x.id === state.view)?.label || "YashFin OS";

    const root = $("view-root");
    root.innerHTML = ({ home: viewHome, entries: viewEntries, ledger: viewLedger, accounts: viewAccounts, tips: viewTips, settings: viewSettings }[state.view] || viewHome)();
    const tip = $("chart-tooltip");
    root.querySelectorAll("[data-tip]").forEach((el) => {
      el.onmousemove = (e) => { tip.innerHTML = el.dataset.tip; tip.classList.add("show"); tip.style.left = `${e.clientX + 12}px`; tip.style.top = `${e.clientY - 36}px`; };
      el.onmouseleave = () => tip.classList.remove("show");
    });
    bind(root);
  }

  function bind(root) {
    root.querySelectorAll("[data-go]").forEach((el) => el.onclick = () => go(el.dataset.go));
    const refreshZone = () => {
      const z = $("entries-zone"); if (!z) return; z.innerHTML = entriesTableHTML();
      z.querySelectorAll("[data-sel]").forEach((cb) => cb.onchange = () => { cb.checked ? state.selectedIds.add(cb.dataset.sel) : state.selectedIds.delete(cb.dataset.sel); refreshZone(); });
      z.querySelector("#sel-all")?.addEventListener("change", (e) => { filteredEntries().forEach((r) => e.target.checked ? state.selectedIds.add(r.id) : state.selectedIds.delete(r.id)); refreshZone(); });
      z.querySelector("#btn-sel-clear")?.addEventListener("click", () => { state.selectedIds.clear(); refreshZone(); });
      z.querySelector("#btn-bulk-del")?.addEventListener("click", async () => {
        const n = state.selectedIds.size; if (!n || !confirm(`Delete ${n} selected entries?`)) return;
        state.data.transactions = state.data.transactions.filter((x) => !state.selectedIds.has(x.id));
        state.selectedIds.clear(); await persist(); render(); toast(`Deleted ${n} entries.`, "ok");
      });
      z.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => openEditEntryModal(b.dataset.edit));
      z.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
        const tx = state.data.transactions.find((x) => x.id === b.dataset.del);
        if (tx && tx.ledgerItemId) {
          const item = state.data.ledgerItems.find((i) => i.id === tx.ledgerItemId);
          if (item) {
            item.settledAmount = Math.max(0, Number(item.settledAmount || 0) - Number(tx.amount || 0));
            item.settled = item.settledAmount >= Number(item.amount) - 0.01;
          }
        }
        state.selectedIds.delete(b.dataset.del);
        state.data.transactions = state.data.transactions.filter((x) => x.id !== b.dataset.del);
        await persist(); render();
      });
      z.querySelector("#e-clear")?.addEventListener("click", () => { state.search = ""; state.typeFilter = "all"; state.accFilter = "all"; render(); });
    };
    root.querySelector("#e-search")?.addEventListener("input", (e) => { state.search = e.target.value; refreshZone(); });
    root.querySelector("#e-type")?.addEventListener("change", (e) => { state.typeFilter = e.target.value; refreshZone(); });
    root.querySelector("#e-acc")?.addEventListener("change", (e) => { state.accFilter = e.target.value; refreshZone(); });
    root.querySelector("#e-reset")?.addEventListener("click", () => { state.search = ""; state.typeFilter = "all"; state.accFilter = "all"; render(); });
    root.querySelector("#e-bulk")?.addEventListener("click", openBulkModal);
    root.querySelector("#e-csv")?.addEventListener("click", exportCSV);
    refreshZone();

    root.querySelectorAll("[data-lt]").forEach((b) => b.onclick = () => { state.ledgerTab = b.dataset.lt; render(); });
    root.querySelector("#l-add")?.addEventListener("click", () => openQuickAddModal(state.ledgerTab));
    root.querySelectorAll("[data-wa]").forEach((b) => b.onclick = () => {
      const x = state.data.ledgerItems.find((i) => i.id === b.dataset.wa); if (!x) return;
      const rem = Math.max(0, Number(x.amount) - Number(x.settledAmount || 0));
      copyText(`Hi ${x.name}, friendly reminder about ${inr(rem)}${x.note ? ` (${x.note})` : ""}. Please send on UPI whenever free. Thanks!`, "Reminder copied!");
    });
    root.querySelectorAll("[data-stl]").forEach((b) => b.onclick = () => openSettleModal(b.dataset.stl));
    root.querySelectorAll("[data-dl]").forEach((b) => b.onclick = async () => { state.data.ledgerItems = state.data.ledgerItems.filter((i) => i.id !== b.dataset.dl); await persist(); render(); });

    root.querySelector("#a-add")?.addEventListener("click", () => openAccModal());
    root.querySelectorAll("[data-ae]").forEach((b) => b.onclick = () => openAccModal(state.data.accounts.find((x) => x.id === b.dataset.ae)));
    root.querySelectorAll("[data-ar]").forEach((b) => b.onclick = () => openRemoveAccModal(b.dataset.ar));
    root.querySelectorAll("[data-au]").forEach((b) => b.onclick = async () => { const a = state.data.accounts.find((x) => x.id === b.dataset.au); if (a) { a.archived = false; await persist(); render(); } });

    root.querySelectorAll("[data-md]").forEach((b) => b.onclick = async () => { state.data.settings.mode = b.dataset.md; applyTheme(b.dataset.md, state.data.settings.palette); await persist(); render(); });
    root.querySelectorAll("[data-pl]").forEach((b) => b.onclick = async () => { state.data.settings.palette = b.dataset.pl; applyTheme(state.data.settings.mode, b.dataset.pl); await persist(); render(); });
    root.querySelector("#s-bio-on")?.addEventListener("click", () => openModal("Enable Face ID / Touch ID", `<div class="field"><label>Confirm your PIN once</label><input id="bp" type="password" inputmode="numeric" maxlength="6" class="input pin-input" /></div>`, `<button class="btn btn-primary" id="bp-go">Enable</button>`, (rt, close) => {
      rt.querySelector("#bp-go").onclick = async () => {
        try { await YFVault.enrollBiometric(rt.querySelector("#bp").value); close(); toast("Face ID / Touch ID enabled!", "ok"); }
        catch (err) { toast(err.message, "err", 5000); }
      };
    }));
    root.querySelector("#s-bio-off")?.addEventListener("click", async () => { await YFVault.disableBiometric(); toast("Biometric unlock disabled.", "info"); });
    root.querySelector("#s-grace")?.addEventListener("change", async (e) => { state.data.settings.graceMin = Number(e.target.value); await persist(); });
    root.querySelector("#s-idle")?.addEventListener("change", async (e) => { state.data.settings.idleMin = Number(e.target.value); await persist(); resetIdle(); });
    root.querySelector("#s-buf")?.addEventListener("change", async (e) => { state.data.settings.savingBuffer = Number(e.target.value) || 0; await persist(); });
    root.querySelector("#s-cats")?.addEventListener("change", async (e) => { state.data.categories = e.target.value.split(",").map((x) => x.trim()).filter(Boolean); await persist(); toast("Categories saved!", "ok"); });
    root.querySelector("#s-health")?.addEventListener("click", () => {
      const hr = YFEngine.runHealthCheck(state.data);
      const box = root.querySelector("#s-diag-box"); if (!box) return;
      box.innerHTML = `<div class="banner ${hr.ok ? "in" : "warn"}" style="margin:6px 0 0;"><span class="fs-xs">${hr.ok ? "✓ Health Check passed! Zero orphans or settlement mismatches." : hr.issues.map(esc).join(" · ")}</span></div>`;
    });
    root.querySelector("#s-test-sms")?.addEventListener("click", () => {
      const res = YFEngine.runParserSelfTest();
      const okAll = res.every((r) => r.passed);
      const box = root.querySelector("#s-diag-box"); if (!box) return;
      box.innerHTML = `<div class="banner ${okAll ? "in" : "out"}" style="margin:6px 0 0;flex-direction:column;align-items:flex-start;gap:4px;">
        <b class="fs-xs">${okAll ? "✓ All 6 SMS parser tests passed!" : "✕ Some parser tests failed"}</b>
        ${res.map((r) => `<div class="fs-xs">${r.passed ? "✓" : "✕"} ${esc(r.name)} → <b>${r.got === "in" ? "Money In" : "Money Out"}</b> (${esc(r.reason)})</div>`).join("")}
      </div>`;
    });
    root.querySelector("#s-url")?.addEventListener("change", async (e) => { const u = e.target.value.trim().replace(/\/$/, ""); state.data.settings.backendUrl = u; localStorage.setItem("yf_backend_url", u); await persist(); });
    root.querySelector("#s-push")?.addEventListener("click", syncPush);
    root.querySelector("#s-pull")?.addEventListener("click", syncPull);
    root.querySelector("#s-exp")?.addEventListener("click", async () => { download(JSON.stringify(await YFVault.exportEnvelope(), null, 2), `yashfin-os-backup-${YFEngine.todayISO()}.json`, "application/json"); toast("Backup downloaded!", "ok"); });
    root.querySelector("#s-imp")?.addEventListener("click", () => $("import-backup-file").click());
    root.querySelector("#s-csv")?.addEventListener("click", exportCSV);
    root.querySelector("#s-lo")?.addEventListener("click", openLogoutModal);
  }

  function openEditEntryModal(txId) {
    const tx = state.data.transactions.find((x) => x.id === txId);
    if (!tx) return;
    const accs = state.data.accounts;
    const isSettle = tx.type === "rec_settle" || tx.type === "pay_settle";
    openModal("Edit Entry", `
      <div class="row-2">
        <div class="field"><label for="ed-amt">Amount (₹)</label><input id="ed-amt" type="number" inputmode="decimal" step="0.01" min="0.01" class="input tabular fw-700" value="${esc(tx.amount)}" /></div>
        <div class="field"><label for="ed-type">Type</label><select id="ed-type" class="select">
          <option value="out" ${tx.type === "out" ? "selected" : ""}>Money Out</option>
          <option value="in" ${tx.type === "in" ? "selected" : ""}>Money In</option>
          <option value="transfer" ${tx.type === "transfer" ? "selected" : ""}>Transfer</option>
          ${isSettle ? `<option value="rec_settle" ${tx.type === "rec_settle" ? "selected" : ""}>Receivable Settled (In)</option><option value="pay_settle" ${tx.type === "pay_settle" ? "selected" : ""}>Payable Settled (Out)</option>` : ""}
          <option value="receivable">Move to Receivable</option>
          <option value="payable">Move to Payable</option>
        </select></div>
      </div>
      <div class="row-2">
        <div class="field"><label for="ed-date">Date</label><input id="ed-date" type="date" class="input" value="${esc(tx.date || YFEngine.todayISO())}" />
          <div class="chip-row">
            <button type="button" class="chip" data-edchip="${YFEngine.todayISO()}">Today</button>
            <button type="button" class="chip" data-edchip="${YFEngine.yesterdayISO()}">Yesterday</button>
          </div>
        </div>
        <div class="field" id="ed-acc-wrap"><label for="ed-acc">Account</label><select id="ed-acc" class="select">${accs.map((a) => `<option value="${a.id}" ${a.id === tx.accountId ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></div>
      </div>
      <div class="field ${tx.type === "transfer" ? "" : "hidden"}" id="ed-to-wrap"><label for="ed-to">To Account</label><select id="ed-to" class="select">${accs.map((a) => `<option value="${a.id}" ${a.id === tx.toAccountId ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></div>
      <div class="field" id="ed-cat-wrap"><label for="ed-cat">Category</label><select id="ed-cat" class="select">${[...new Set([...cats(), tx.category || "Other"])].map((c) => `<option value="${esc(c)}" ${c === tx.category ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
      <div class="field"><label for="ed-note">Note / Person</label><input id="ed-note" class="input" value="${esc(tx.note || "")}" /></div>`,
      `<button class="btn" id="ed-cancel">Cancel</button><button class="btn btn-primary" id="ed-save">Save Changes</button>`,
      (r, close) => {
        const typeEl = r.querySelector("#ed-type");
        const sync = () => {
          const t = typeEl.value;
          const isP = t === "receivable" || t === "payable";
          r.querySelector("#ed-to-wrap").classList.toggle("hidden", t !== "transfer");
          r.querySelector("#ed-acc-wrap").classList.toggle("hidden", isP);
          r.querySelector("#ed-cat-wrap").classList.toggle("hidden", t === "transfer" || isP);
        };
        sync();
        typeEl.onchange = sync;
        r.querySelectorAll("[data-edchip]").forEach((ch) => ch.onclick = () => { r.querySelector("#ed-date").value = ch.dataset.edchip; });
        r.querySelector("#ed-cancel").onclick = close;

        r.querySelector("#ed-save").onclick = async () => {
          const amount = Number(r.querySelector("#ed-amt").value);
          if (!amount || amount <= 0) { toast("Enter a valid positive amount.", "warn"); return; }
          const newType = typeEl.value;
          const date = r.querySelector("#ed-date").value || YFEngine.todayISO();
          const note = r.querySelector("#ed-note").value.trim();

          // Atomic rollback if this entry previously settled a Receivable/Payable
          if (tx.ledgerItemId) {
            const oldItem = state.data.ledgerItems.find((i) => i.id === tx.ledgerItemId);
            if (oldItem) {
              const oldAmt = Number(tx.amount) || 0;
              oldItem.settledAmount = Math.max(0, Number(oldItem.settledAmount || 0) - oldAmt);
              if (newType === tx.type) {
                oldItem.settledAmount = Math.min(Number(oldItem.amount), oldItem.settledAmount + amount);
              }
              oldItem.settled = oldItem.settledAmount >= Number(oldItem.amount) - 0.01;
            }
          }

          if (newType === "receivable" || newType === "payable") {
            state.data.transactions = state.data.transactions.filter((x) => x.id !== tx.id);
            state.data.ledgerItems.push({ id: uid("l"), kind: newType, name: note || "Person", amount, settledAmount: 0, date, dueDate: "", note: "", settled: false });
          } else {
            const accountId = r.querySelector("#ed-acc").value;
            const toAccountId = newType === "transfer" ? r.querySelector("#ed-to").value : "";
            if (newType === "transfer" && accountId === toAccountId) { toast("Pick two different accounts.", "warn"); return; }
            tx.amount = amount;
            tx.type = newType;
            tx.date = date;
            tx.accountId = accountId;
            tx.toAccountId = toAccountId;
            tx.category = newType === "transfer" ? "Other" : r.querySelector("#ed-cat").value;
            tx.note = note || tx.category;
            if (newType !== "rec_settle" && newType !== "pay_settle") delete tx.ledgerItemId;
          }

          await persist(); close(); render();
          toast("Entry updated & balances recalculated!", "ok");
        };
      });
  }

  function openBulkPreviewModal(items, sourceLabel = "Bulk Import") {
    if (!items.length) { toast("No valid entries found to preview.", "warn"); return; }
    const renderBody = () => {
      const checked = items.filter((x) => x.selected);
      const dups = items.filter((x) => x.isDup).length;
      const sumIn = checked.filter((x) => x.type === "in").reduce((s, x) => s + Number(x.amount || 0), 0);
      const sumOut = checked.filter((x) => x.type === "out").reduce((s, x) => s + Number(x.amount || 0), 0);
      return `
        <div class="banner in" style="margin:0;">
          <span class="fs-sm"><b>${esc(sourceLabel)}:</b> ${items.length} found · <b>${checked.length}</b> selected · <b>${dups}</b> duplicate(s)</span>
          <span class="fs-xs"><span class="amt-in">↓ In: ${inr(sumIn)}</span> · <span class="amt-out">↑ Out: ${inr(sumOut)}</span></span>
        </div>
        <div class="flex gap-2 flex-wrap">
          <button class="btn btn-sm" id="bp-all">Select All</button>
          <button class="btn btn-sm" id="bp-nodup">Deselect Duplicates</button>
        </div>
        <div class="table-wrap" style="max-height:320px;overflow:auto;"><table>
          <thead><tr><th></th><th>Date</th><th>Note</th><th>Type</th><th>Account</th><th>Category</th><th class="text-right" style="color:var(--green);">Money In</th><th class="text-right" style="color:var(--red);">Money Out</th></tr></thead>
          <tbody>${items.map((it, i) => `<tr style="${it.isDup ? "opacity:.65;" : (it.warn ? "background:var(--yellow-soft);" : "")}">
            <td><input type="checkbox" data-bpchk="${i}" ${it.selected ? "checked" : ""} /></td>
            <td class="fs-xs" style="white-space:nowrap;">${esc(it.date)}</td>
            <td><div class="fw-600">${esc(it.note)} ${it.isDup ? `<span class="badge badge-warn">Dup</span>` : ""} ${it.warn ? `<span class="badge badge-warn">Check</span>` : ""}</div><div class="fs-xs muted">${esc(it.reason || "")}</div></td>
            <td><select class="select" style="min-height:34px;padding:3px 26px 3px 8px;font-size:12.5px;" data-bptype="${i}">
              <option value="out" ${it.type === "out" ? "selected" : ""}>Money Out</option>
              <option value="in" ${it.type === "in" ? "selected" : ""}>Money In</option>
              <option value="transfer" ${it.type === "transfer" ? "selected" : ""}>Transfer</option>
            </select></td>
            <td><select class="select" style="min-height:34px;padding:3px 26px 3px 8px;font-size:12.5px;" data-bpacc="${i}">
              ${state.c.activeAccounts.map((a) => `<option value="${a.id}" ${a.id === it.accountId ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
            </select></td>
            <td><select class="select" style="min-height:34px;padding:3px 26px 3px 8px;font-size:12.5px;" data-bpcat="${i}">
              ${cats().map((c) => `<option value="${esc(c)}" ${c === it.category ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select></td>
            <td class="text-right">${it.type === "in" ? `<span class="amt-in">↓ ${inr(it.amount)}</span>` : `<span class="amt-dash">—</span>`}</td>
            <td class="text-right">${it.type === "transfer" ? `<span class="badge badge-xfer">⇄ ${inr(it.amount)}</span>` : (it.type === "out" ? `<span class="amt-out">↑ ${inr(it.amount)}</span>` : `<span class="amt-dash">—</span>`)}</td>
          </tr>`).join("")}</tbody>
        </table></div>`;
    };

    const mount = (r, close) => {
      const redraw = () => {
        r.querySelector(".modal-body").innerHTML = renderBody();
        const cnt = items.filter((x) => x.selected).length;
        r.querySelector("#bp-save").textContent = `Confirm & Import ${cnt} ${cnt === 1 ? "Entry" : "Entries"}`;
        r.querySelector("#bp-all").onclick = () => { items.forEach((x) => { x.selected = true; }); redraw(); };
        r.querySelector("#bp-nodup").onclick = () => { items.forEach((x) => { if (x.isDup) x.selected = false; }); redraw(); };
        r.querySelectorAll("[data-bpchk]").forEach((cb) => cb.onchange = () => { items[Number(cb.dataset.bpchk)].selected = cb.checked; redraw(); });
        r.querySelectorAll("[data-bptype]").forEach((el) => el.onchange = () => { items[Number(el.dataset.bptype)].type = el.value; items[Number(el.dataset.bptype)].warn = false; redraw(); });
        r.querySelectorAll("[data-bpacc]").forEach((el) => el.onchange = () => { items[Number(el.dataset.bpacc)].accountId = el.value; });
        r.querySelectorAll("[data-bpcat]").forEach((el) => el.onchange = () => { items[Number(el.dataset.bpcat)].category = el.value; });
      };
      redraw();
      r.querySelector("#bp-cancel").onclick = close;
      r.querySelector("#bp-save").onclick = async () => {
        const picked = items.filter((x) => x.selected);
        if (!picked.length) { toast("Select at least 1 entry to import.", "warn"); return; }
        const fallbackAcc = state.c.activeAccounts[0]?.id || "";
        for (const it of picked) {
          state.data.transactions.unshift({
            id: uid("t"), date: it.date, type: it.type, amount: it.amount,
            accountId: it.accountId || fallbackAcc,
            category: it.type === "transfer" ? "Other" : it.category,
            note: it.note
          });
        }
        await persist(); close(); go("entries");
        toast(`Imported ${picked.length} entries (${items.length - picked.length} skipped).`, "ok", 4000);
      };
    };

    openModal("Preview & Confirm Import", "", `<button class="btn" id="bp-cancel">Cancel</button><button class="btn btn-primary" id="bp-save">Confirm &amp; Import</button>`, mount, "lg");
  }

  function openBulkModal() {
    openModal("Bulk SMS / CSV Import", `
      <div class="fs-xs muted">Paste bank SMS alerts or upload a <b>.csv</b> file. You will always see a <b>Preview &amp; Confirm</b> screen before anything is saved.</div>
      <textarea class="textarea" id="bk-in" placeholder="A/c XX123 debited for Rs 450 at Zomato on 26-12-2026&#10;Rs.5,000 credited to A/c XX123 from Family on 26-12-2026"></textarea>
      <div class="flex gap-2 flex-wrap">
        <button class="btn btn-primary btn-sm" id="bk-parse">Preview Pasted Alerts</button>
        <button class="btn btn-sm" id="bk-csv">Upload .csv</button>
        <button class="btn btn-ghost btn-sm" id="bk-sample">Fill Sample SMS</button>
      </div>`,
      `<button class="btn" id="bk-x">Close</button>`,
      (r, close) => {
        r.querySelector("#bk-x").onclick = close;
        r.querySelector("#bk-sample").onclick = () => {
          r.querySelector("#bk-in").value = "A/c XX123 debited for Rs 450.00; UPI Ref 612345 to Zomato on 26-12-2026\n\nYour A/c XX123 debited by INR 1,200.00 and merchant credited via UPI\n\nDear Customer, Rs.12,000.00 credited to A/c XX123 from Family on 20-12-2026\n\nINR 349.00 refund credited to your bank A/c XX123";
        };
        r.querySelector("#bk-csv").onclick = () => { close(); $("import-csv-file").click(); };
        r.querySelector("#bk-parse").onclick = () => {
          const ex = new Set(state.data.transactions.map((t) => YFEngine.fingerprint(t)));
          const items = YFEngine.parseBulkSMS(r.querySelector("#bk-in").value, ex, state.c.activeAccounts[0]?.id || "");
          close();
          openBulkPreviewModal(items, "SMS Alerts");
        };
      });
  }
  function openAccModal(acc = null) {
    openModal(acc ? "Edit Account" : "Add Bank / Cash", `
      <div class="row-2"><div class="field"><label>Name</label><input id="am-n" class="input" value="${esc(acc?.name || "")}" /></div><div class="field"><label>Type</label><select id="am-t" class="select"><option value="bank" ${acc?.type === "bank" ? "selected" : ""}>Bank</option><option value="cash" ${acc?.type === "cash" ? "selected" : ""}>Cash</option></select></div></div>
      <div class="field"><label>Opening Balance (₹)</label><input id="am-b" type="number" inputmode="decimal" class="input" value="${esc(acc?.openingBalance ?? 0)}" /></div>`,
      `<button class="btn btn-primary" id="am-s">Save</button>`,
      (r, close) => { r.querySelector("#am-s").onclick = async () => {
        const name = r.querySelector("#am-n").value.trim(); if (!name) return;
        const rec = { id: acc ? acc.id : uid("acc"), name, type: r.querySelector("#am-t").value, openingBalance: Number(r.querySelector("#am-b").value) || 0, archived: acc?.archived || false };
        if (acc) Object.assign(acc, rec); else state.data.accounts.push(rec);
        await persist(); close(); render(); toast("Account saved!", "ok");
      }; });
  }
  function openRemoveAccModal(accId) {
    const acc = state.c.accMap.get(accId); if (!acc) return;
    const others = state.c.activeAccounts.filter((a) => a.id !== accId);
    if (!acc.txCount) { if (!confirm(`Delete "${acc.name}"?`)) return; state.data.accounts = state.data.accounts.filter((a) => a.id !== accId); persist().then(render); return; }
    openModal(`Remove "${acc.name}"`, `
      <div class="fs-sm">This account has <b>${acc.txCount}</b> transaction(s):</div>
      <div class="field"><label>Move transactions to another account, then delete</label><div class="flex gap-2"><select id="ra-to" class="select">${others.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select><button class="btn btn-out" id="ra-mv" ${others.length ? "" : "disabled"}>Move &amp; Delete</button></div></div>
      <button class="btn btn-primary" id="ra-ar">Archive (Keep history)</button>`,
      `<button class="btn" id="ra-no">Cancel</button>`,
      (r, close) => {
        r.querySelector("#ra-no").onclick = close;
        r.querySelector("#ra-ar").onclick = async () => { state.data.accounts.find((a) => a.id === accId).archived = true; await persist(); close(); render(); toast("Archived.", "ok"); };
        r.querySelector("#ra-mv").onclick = async () => {
          const to = r.querySelector("#ra-to").value;
          for (const t of state.data.transactions) { if (t.accountId === accId) t.accountId = to; if (t.toAccountId === accId) t.toAccountId = to; }
          state.data.accounts = state.data.accounts.filter((a) => a.id !== accId); await persist(); close(); render(); toast("Moved & deleted.", "ok");
        };
      });
  }
  function openSettleModal(id) {
    const x = state.data.ledgerItems.find((i) => i.id === id); if (!x) return;
    const rem = Math.max(0, Number(x.amount) - Number(x.settledAmount || 0));
    openModal(`Settle ${x.name}`, `
      <div class="field"><label>Amount (Remaining: ${inr(rem)})</label><input id="st-a" type="number" inputmode="decimal" class="input tabular" value="${rem}" max="${rem}" /></div>
      <div class="field"><label>Account</label><select id="st-acc" class="select">${state.c.activeAccounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></div>`,
      `<button class="btn btn-primary" id="st-s">Save Settlement</button>`,
      (r, close) => { r.querySelector("#st-s").onclick = async () => {
        const amt = Number(r.querySelector("#st-a").value); if (!amt || amt <= 0) return;
        x.settledAmount = Number(x.settledAmount || 0) + amt; if (x.settledAmount >= Number(x.amount) - 0.01) x.settled = true;
        state.data.transactions.unshift({
          id: uid("t"), date: YFEngine.todayISO(),
          type: x.kind === "receivable" ? "rec_settle" : "pay_settle",
          amount: amt, accountId: r.querySelector("#st-acc").value,
          ledgerItemId: x.id,
          category: x.kind === "receivable" ? "Pocket Money" : "Payable Settled",
          note: `${x.name} (${x.kind === "receivable" ? "Receivable" : "Payable"} settled)`
        });
        await persist(); close(); render(); toast("Settled!", "ok");
      }; });
  }
  async function syncPush() {
    const url = (state.data.settings?.backendUrl || localStorage.getItem("yf_backend_url") || "").replace(/\/$/, "");
    if (!url) { toast("Set Sync Server URL in Settings first.", "warn"); return; }
    try {
      const r = await fetch(`${url}/api/sync/${state.savedMobile}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(await YFVault.exportEnvelope()) });
      if (!r.ok) throw new Error("Server error"); toast("Synced up!", "ok");
    } catch (e) { toast(`Sync failed: ${e.message}`, "err"); }
  }
  async function syncPull() {
    const url = (state.data.settings?.backendUrl || localStorage.getItem("yf_backend_url") || "").replace(/\/$/, "");
    if (!url) { toast("Set Sync Server URL in Settings first.", "warn"); return; }
    try {
      const r = await fetch(`${url}/api/sync/${state.savedMobile}`); if (!r.ok) throw new Error("No remote snapshot yet.");
      const env = await r.json();
      openModal("Unlock Synced Snapshot", `<div class="field"><label>PIN</label><input id="sp-p" type="password" inputmode="numeric" maxlength="6" class="input pin-input" /></div>`, `<button class="btn btn-primary" id="sp-go">Load</button>`, (rt, close) => {
        rt.querySelector("#sp-go").onclick = async () => {
          try { const res = await YFVault.importEnvelope(env, state.savedMobile, rt.querySelector("#sp-p").value); close(); await onUnlock(res.data, res.mobile); toast("Synced down!", "ok"); }
          catch (err) { toast(err.message, "err"); }
        };
      });
    } catch (e) { toast(`Pull failed: ${e.message}`, "err"); }
  }
  function exportCSV() {
    const rows = [["Date", "Type", "Category", "Note", "Money In", "Money Out", "Transfer"]];
    for (const t of filteredEntries()) {
      const isIn = t.type === "in" || t.type === "rec_settle";
      rows.push([t.date, t.type, t.category || "", `"${String(t.note || "").replace(/"/g, '""')}"`, isIn ? t.amount : "", (!isIn && t.type !== "transfer") ? t.amount : "", t.type === "transfer" ? t.amount : ""]);
    }
    download(rows.map((r) => r.join(",")).join("\n"), `yashfin-os-${YFEngine.todayISO()}.csv`, "text/csv");
    toast("CSV exported!", "ok");
  }

  /* ---- INIT ---- */
  async function init() {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
    sysDarkQuery.addEventListener("change", () => { if ((state.data?.settings?.mode || localStorage.getItem("yf_mode") || "system") === "system") applyTheme(); });
    applyTheme();
    await showLock(false);

    $("btn-switch-id").onclick = () => showLock(true);
    $("auth-forgot").onclick = openForgotModal;
    $("auth-go").onclick = async () => {
      const err = $("auth-err"); err.classList.add("hidden");
      const pin = $("auth-pin").value.trim();
      try {
        if (!state.hasVault) {
          const mobile = YFVault.normMobile($("auth-mobile").value);
          // If an existing vault already belongs to this mobile ID, UNLOCK it instead of creating a new one!
          const realHasVault = await YFVault.hasVault();
          const realMeta = await YFVault.getMeta();
          if (realHasVault && realMeta && YFVault.normMobile(realMeta.mobile) === mobile) {
            const data = await YFVault.unlock(mobile, pin);
            await onUnlock(data, mobile);
            toast("Welcome back! Opened your existing account.", "ok");
            return;
          }
          if (pin !== $("auth-pin2").value.trim()) throw new Error("Both PINs must match.");
          if (realHasVault && !confirm("This browser already has saved data for another Mobile ID. Replace it with a brand-new empty vault?")) return;
          const data = emptyData(), res = await YFVault.setup({ mobile, pin, data, allowOverwrite: realHasVault });
          await onUnlock(data, res.mobile); showRecovery(res.recoveryCode);
        } else {
          await onUnlock(await YFVault.unlock(state.savedMobile, pin), state.savedMobile);
        }
      } catch (e) {
        if (e.message === "EXISTING_MOBILE") {
          err.textContent = "This Mobile Number already exists on this device. Please enter your existing PIN to unlock.";
        } else {
          err.textContent = e.message;
        }
        err.classList.remove("hidden");
      }
    };
    $("auth-bio").onclick = async () => {
      try { await onUnlock(await YFVault.unlockBiometric(), state.savedMobile); }
      catch (e) { $("auth-err").textContent = e.message; $("auth-err").classList.remove("hidden"); }
    };
    $("auth-pin").onkeydown = (e) => { if (e.key === "Enter") $("auth-go").click(); };
    $("auth-sample").onclick = async () => {
      const data = sampleData(), res = await YFVault.setup({ mobile: "9876543210", pin: "1234", data });
      await onUnlock(data, res.mobile); showRecovery(res.recoveryCode);
      toast("Sample ready! Mobile: 9876543210 · PIN: 1234", "ok");
    };
    $("top-mode-btn").onclick = async () => {
      const order = ["light", "dark", "system"];
      const cur = state.data?.settings?.mode || localStorage.getItem("yf_mode") || "system";
      const next = order[(order.indexOf(cur) + 1) % order.length];
      applyTheme(next, state.data?.settings?.palette);
      if (state.data) { state.data.settings.mode = next; await persist(); }
      toast(`Mode: ${next}`, "info", 1600);
    };
    $("side-lock").onclick = lockNow; $("top-lock").onclick = lockNow; $("side-logout").onclick = openLogoutModal;
    $("side-new-btn").onclick = () => openQuickAddModal("out");
    $("fab-add").onclick = () => openQuickAddModal("out");
    $("btn-sync-top").onclick = syncPush;
    document.querySelectorAll("#bottom-nav .bnav-btn").forEach((b) => b.onclick = () => go(b.dataset.view));

    $("import-backup-file").onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => {
        let env; try { env = JSON.parse(r.result); } catch { toast("Invalid JSON.", "err"); return; }
        openModal("Restore Backup", `<div class="field"><label>Mobile ID</label><input id="rb-m" class="input" value="${esc(env.mobile || state.savedMobile)}" /></div><div class="field"><label>PIN</label><input id="rb-p" type="password" inputmode="numeric" maxlength="6" class="input pin-input" /></div>`, `<button class="btn btn-primary" id="rb-go">Restore</button>`, (rt, close) => {
          rt.querySelector("#rb-go").onclick = async () => {
            try { const res = await YFVault.importEnvelope(env, rt.querySelector("#rb-m").value, rt.querySelector("#rb-p").value); close(); await onUnlock(res.data, res.mobile); toast("Restored!", "ok"); }
            catch (err) { toast(err.message, "err"); }
          };
        });
      }; r.readAsText(f); e.target.value = "";
    };
    $("import-csv-file").onchange = (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => {
        const raw = String(r.result || "");
        if (raw.startsWith("PK") && raw.includes("[Content_Types].xml")) { toast("Excel (.xlsx) detected! Save As → CSV (.csv) first.", "warn", 5500); return; }
        const p = YFEngine.parseCSV(raw); if (!p.headers.length) { toast("CSV is empty.", "warn"); return; }
        const ex = new Set(state.data.transactions.map((t) => YFEngine.fingerprint(t)));
        const iD = p.headers.findIndex((h) => /date/i.test(h)), iN = p.headers.findIndex((h) => /desc|note|narr|partic/i.test(h));
        const iDr = p.headers.findIndex((h) => /debit|withdraw|dr/i.test(h)), iCr = p.headers.findIndex((h) => /credit|deposit|cr/i.test(h)), iA = p.headers.findIndex((h) => /amt|amount/i.test(h));
        const seen = new Set(ex), items = [];
        for (const row of p.rows) {
          const num = (v) => Math.abs(Number(String(v || "").replace(/[₹$,\s]/g, "")) || 0);
          let amt = 0, type = "out", reason = "";
          if (iDr >= 0 && num(row[iDr]) > 0) { amt = num(row[iDr]); type = "out"; reason = "Debit column"; }
          else if (iCr >= 0 && num(row[iCr]) > 0) { amt = num(row[iCr]); type = "in"; reason = "Credit column"; }
          else if (iA >= 0) {
            const v = Number(String(row[iA] || "").replace(/[₹$,\s]/g, "")) || 0;
            amt = Math.abs(v);
            const noteTxt = iN >= 0 ? row[iN] : "";
            const dir = YFEngine.detectDirection(noteTxt);
            type = v < 0 ? "out" : dir.type;
            reason = v < 0 ? "Negative amount" : dir.reason;
          }
          if (!amt) continue;
          const note = (iN >= 0 ? row[iN] : "Imported").slice(0, 50);
          const item = { date: YFEngine.normalizeDate(iD >= 0 ? row[iD] : ""), amount: amt, note, type, reason, warn: false, accountId: state.c.activeAccounts[0]?.id || "", category: YFEngine.guessCategory(note) };
          const fp = YFEngine.fingerprint(item); item.isDup = seen.has(fp); item.selected = !item.isDup; seen.add(fp);
          items.push(item);
        }
        openBulkPreviewModal(items, f.name);
      }; r.readAsText(f); e.target.value = "";
    };

    document.addEventListener("keydown", (e) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (e.key === "Escape") { closeModal(); return; }
      if (!state.data || tag === "input" || tag === "textarea" || tag === "select" || e.ctrlKey || e.metaKey) return;
      if (e.key === "n" || e.key === "N") { e.preventDefault(); openQuickAddModal("out"); }
      else if (e.key === "/") { e.preventDefault(); if (state.view !== "entries") go("entries"); setTimeout(() => $("e-search")?.focus(), 40); }
    });
    ["click", "keydown", "touchstart"].forEach((ev) => document.addEventListener(ev, resetIdle, { passive: true }));
    document.addEventListener("visibilitychange", () => {
      if (!state.data) return;
      if (document.hidden) { if (state.data.settings?.strictHide) lockNow(); else state.hiddenAt = Date.now(); }
      else if (state.hiddenAt) {
        const g = Number(state.data.settings?.graceMin ?? 5), away = Date.now() - state.hiddenAt; state.hiddenAt = null;
        if (g > 0 && away >= g * 60000) lockNow(); else resetIdle();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
