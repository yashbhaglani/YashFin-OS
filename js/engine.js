/* =========================================================================
   YashFin OS — Engine (Bank & Cash Only, ZERO Credit Cards)
   ========================================================================= */

window.YFEngine = (() => {
  "use strict";

  const DEFAULT_CATS = ["Food", "Travel", "Groceries", "College", "Bills", "Shopping", "Pocket Money", "Refunds", "Fun", "Health", "Other"];
  const CAT_KEYS = [
    ["Food", ["zomato", "swiggy", "pizza", "burger", "cafe", "coffee", "chai", "restaurant", "mess", "canteen", "food", "dominos", "kfc"]],
    ["Groceries", ["blinkit", "zepto", "instamart", "bigbasket", "dmart", "grocery", "milk", "vegetables", "mart"]],
    ["Travel", ["uber", "ola", "rapido", "metro", "irctc", "train", "bus", "petrol", "fuel", "auto", "cab", "redbus", "indigo"]],
    ["College", ["college", "tuition", "exam", "hostel", "book", "stationery", "xerox", "print", "udemy", "coursera", "fee", "school"]],
    ["Bills", ["jio", "airtel", "recharge", "electricity", "wifi", "broadband", "rent", "water", "gas", "bill"]],
    ["Shopping", ["amazon", "flipkart", "myntra", "ajio", "meesho", "nykaa", "zara", "shop", "store", "mall"]],
    ["Fun", ["netflix", "spotify", "prime", "hotstar", "bookmyshow", "pvr", "movie", "game", "steam"]],
    ["Health", ["apollo", "pharmeasy", "1mg", "pharmacy", "medical", "hospital", "clinic", "doctor", "gym"]],
    ["Refunds", ["refund", "cashback", "reversal", "rev"]],
    ["Pocket Money", ["pocket money", "allowance", "parents", "dad", "mom", "family", "stipend", "salary"]]
  ];

  const dateISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const todayISO = () => dateISO(new Date());
  const yesterdayISO = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dateISO(d); };
  const parseDate = (s) => {
    if (!s) return null;
    const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
    return (y && m && d) ? new Date(y, m - 1, d) : null;
  };
  const daysBetween = (a, b) => Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);

  function guessCategory(text) {
    const low = String(text || "").toLowerCase();
    for (const [cat, keys] of CAT_KEYS) if (keys.some((k) => low.includes(k))) return cat;
    return "Other";
  }

  function normalizeDate(raw) {
    if (!raw) return todayISO();
    const s = String(raw).trim();
    let m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
    m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (m) { let y = m[3]; if (y.length === 2) y = "20" + y; return `${y}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`; }
    const mo = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };
    m = s.match(/(\d{1,2})[-\s/]([a-z]{3})[a-z]*[-\s/,]*(\d{2,4})?/i);
    if (m && mo[m[2].toLowerCase()]) { let y = m[3] || String(new Date().getFullYear()); if (y.length === 2) y = "20" + y; return `${y}-${mo[m[2].toLowerCase()]}-${String(m[1]).padStart(2, "0")}`; }
    return todayISO();
  }

  const fingerprint = (it) => `${it.date || ""}|${Math.round((Number(it.amount) || 0) * 100)}|${String(it.note || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 18)}`;

  function compute(data) {
    const now = new Date();
    const curM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const prevD = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevM = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, "0")}`;

    const accounts = (data.accounts || []).map((a) => ({ ...a, balance: Number(a.openingBalance) || 0, txCount: 0 }));
    const accMap = new Map(accounts.map((a) => [a.id, a]));

    let monthIn = 0, monthOut = 0, prevMonthOut = 0;
    const catMap = new Map();
    const trendMap = new Map();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      trendMap.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, { in: 0, out: 0 });
    }

    for (const t of (data.transactions || [])) {
      const amt = Number(t.amount) || 0, ym = (t.date || "").slice(0, 7);
      if (t.accountId && accMap.has(t.accountId)) accMap.get(t.accountId).txCount++;
      if (t.toAccountId && accMap.has(t.toAccountId)) accMap.get(t.toAccountId).txCount++;

      if (t.type === "in") {
        if (accMap.has(t.accountId)) accMap.get(t.accountId).balance += amt;
        if (ym === curM) monthIn += amt;
        if (trendMap.has(ym)) trendMap.get(ym).in += amt;
      } else if (t.type === "out") {
        if (accMap.has(t.accountId)) accMap.get(t.accountId).balance -= amt;
        if (ym === curM) { monthOut += amt; catMap.set(t.category || "Other", (catMap.get(t.category || "Other") || 0) + amt); }
        else if (ym === prevM) prevMonthOut += amt;
        if (trendMap.has(ym)) trendMap.get(ym).out += amt;
      } else if (t.type === "transfer") {
        if (accMap.has(t.accountId)) accMap.get(t.accountId).balance -= amt;
        if (accMap.has(t.toAccountId)) accMap.get(t.toAccountId).balance += amt;
      } else if (t.type === "rec_settle") {
        if (accMap.has(t.accountId)) accMap.get(t.accountId).balance += amt;
      } else if (t.type === "pay_settle") {
        if (accMap.has(t.accountId)) accMap.get(t.accountId).balance -= amt;
      }
    }

    const activeAccounts = accounts.filter((a) => !a.archived);
    const archivedAccounts = accounts.filter((a) => a.archived);
    const moneyInHand = accounts.reduce((s, a) => s + a.balance, 0);

    const items = data.ledgerItems || [];
    const recList = items.filter((x) => x.kind === "receivable"), payList = items.filter((x) => x.kind === "payable");
    const recOpen = recList.filter((x) => !x.settled).reduce((s, x) => s + Math.max(0, Number(x.amount) - Number(x.settledAmount || 0)), 0);
    const recSettled = recList.reduce((s, x) => s + Math.min(Number(x.amount), Number(x.settledAmount || 0)), 0);
    const payOpen = payList.filter((x) => !x.settled).reduce((s, x) => s + Math.max(0, Number(x.amount) - Number(x.settledAmount || 0)), 0);
    const paySettled = payList.reduce((s, x) => s + Math.min(Number(x.amount), Number(x.settledAmount || 0)), 0);

    const daysLeft = Math.max(1, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1);
    const buffer = Number(data.settings?.savingBuffer) || 1500;
    const safeToday = Math.max(0, Math.floor((moneyInHand - payOpen - buffer) / daysLeft));

    const reminders = [];
    for (const x of items) {
      if (x.settled) continue;
      const rem = Math.max(0, Number(x.amount) - Number(x.settledAmount || 0));
      const age = x.date ? daysBetween(parseDate(x.date), now) : 0;
      const pastDue = x.dueDate && daysBetween(parseDate(x.dueDate), now) > 0;
      if (pastDue || age >= 7) {
        reminders.push({
          id: x.id, kind: x.kind, name: x.name, rem, age, note: x.note || "",
          title: x.kind === "receivable"
            ? `${x.name} owes you ₹${rem.toLocaleString("en-IN")} (${pastDue ? "Overdue" : age + "d old"})`
            : `You owe ${x.name} ₹${rem.toLocaleString("en-IN")} (${pastDue ? "Overdue" : age + "d old"})`
        });
      }
    }

    const tips = [];
    if (prevMonthOut > 0 && monthOut > prevMonthOut * 1.15) tips.push({ icon: "📈", title: `Spending is up ₹${Math.round(monthOut - prevMonthOut).toLocaleString("en-IN")} vs last month`, text: `Money Out this month is ₹${Math.round(monthOut).toLocaleString("en-IN")} vs ₹${Math.round(prevMonthOut).toLocaleString("en-IN")} last month.` });
    if (recOpen > 0 && payOpen > 0) tips.push({ icon: "🤝", title: "Open Receivables can cover Payables", text: `Collecting ₹${Math.round(recOpen).toLocaleString("en-IN")} covers ${recOpen >= payOpen ? "all" : "part"} of your ₹${Math.round(payOpen).toLocaleString("en-IN")} Payables.` });
    if (moneyInHand >= buffer + payOpen + 3000) tips.push({ icon: "🌱", title: "Healthy cash buffer", text: `After ₹${Math.round(payOpen).toLocaleString("en-IN")} Payables and ₹${buffer.toLocaleString("en-IN")} buffer, you have ₹${Math.round(moneyInHand - payOpen - buffer).toLocaleString("en-IN")} extra.` });
    else if (moneyInHand < buffer && activeAccounts.length) tips.push({ icon: "🛡️", title: `Below your ₹${buffer.toLocaleString("en-IN")} safety buffer`, text: "Hold back extra spends until more Money In arrives or Receivables get settled." });
    const topCat = [...catMap.entries()].sort((a, b) => b[1] - a[1])[0];
    if (topCat && monthOut > 0) tips.push({ icon: "🏷️", title: `Top spend: ${topCat[0]}`, text: `${Math.round((topCat[1] / monthOut) * 100)}% (₹${Math.round(topCat[1]).toLocaleString("en-IN")}) of Money Out this month.` });

    return {
      accounts, activeAccounts, archivedAccounts, accMap,
      moneyInHand, monthIn, monthOut, prevMonthOut,
      recOpen, recSettled, recOpenCount: recList.filter((x) => !x.settled).length,
      payOpen, paySettled, payOpenCount: payList.filter((x) => !x.settled).length,
      safeToday, daysLeft, catMap, trend: [...trendMap.entries()].map(([ym, v]) => ({ ym, ...v })),
      reminders, tips
    };
  }

  function parseBulkSMS(raw, existingSet, defaultAccId) {
    const chunks = String(raw || "").split(/\n{2,}|\n(?=(?:Dear|Rs\.?|INR|₹|Credited|Debited|UPI|Sent|Received))/i).map((s) => s.trim()).filter((s) => s.length > 6);
    const seen = new Set(existingSet || []), out = [];
    for (const line of chunks) {
      const am = line.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
      if (!am) continue;
      const amount = Number(am[1].replace(/,/g, "")); if (!amount || amount <= 0) continue;
      const isIn = /\b(credited|received|deposited|refund|cashback|salary|stipend|cr)\b/i.test(line);
      const dm = line.match(/(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[-\s/](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\s/,]*\d{2,4}?)/i);
      const mm = line.match(/\b(?:at|to|from)\s+([A-Za-z0-9 &*._'-]{2,32}?)(?=\s+(?:on|via|ref|utr|bal|for|\.|$))/i);
      const item = { date: dm ? normalizeDate(dm[1]) : todayISO(), type: isIn ? "in" : "out", amount, note: (mm ? mm[1] : line.slice(0, 36)).trim(), category: guessCategory(line), accountId: defaultAccId };
      const fp = fingerprint(item); item.isDup = seen.has(fp); seen.add(fp); out.push(item);
    }
    return out;
  }

  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false;
    const s = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"') { if (q && s[i + 1] === '"') { cell += '"'; i++; } else q = !q; }
      else if (c === "," && !q) { row.push(cell.trim()); cell = ""; }
      else if (c === "\n" && !q) { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
    return rows.length ? { headers: rows[0], rows: rows.slice(1) } : { headers: [], rows: [] };
  }

  return { DEFAULT_CATS, dateISO, todayISO, yesterdayISO, parseDate, daysBetween, guessCategory, normalizeDate, fingerprint, compute, parseBulkSMS, parseCSV };
})();
