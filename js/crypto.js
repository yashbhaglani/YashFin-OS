/* =========================================================================
   YashFin OS — Web Crypto Vault (PBKDF2 + AES-GCM) + Face ID / Touch ID
   Supports WebAuthn platform biometrics per device with plain-English
   fallback messages when running on file:// or insecure HTTP.
   ========================================================================= */

window.YFVault = (() => {
  "use strict";

  const DB_NAME = "YashFinOS_Vault_v1";
  const STORE = "vault";
  const K_DATA = "data", K_META = "meta", K_REC = "recovery", K_BIO = "biometric";
  const ITER = 120000;
  let _db = null, _key = null, _salt = null, _active = false;
  const te = new TextEncoder(), td = new TextDecoder();

  const b64 = (buf) => {
    const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = ""; for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s);
  };
  const fromB64 = (str) => {
    const bin = atob(str), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  };

  function openDB() {
    if (_db) return Promise.resolve(_db);
    return new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        if (!e.target.result.objectStoreNames.contains(STORE)) e.target.result.createObjectStore(STORE, { keyPath: "id" });
      };
      req.onsuccess = () => { _db = req.result; res(_db); };
      req.onerror = () => rej(req.error);
    });
  }
  const get = async (id) => {
    const db = await openDB();
    return new Promise((res, rej) => {
      const r = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
      r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error);
    });
  };
  const put = async (obj) => {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(obj);
      tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error);
    });
  };
  const clear = async () => {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error);
    });
  };

  async function derive(secret, salt) {
    const base = await crypto.subtle.importKey("raw", te.encode(secret), { name: "PBKDF2" }, false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function enc(obj, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, te.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function dec(iv, ct, key) {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, key, fromB64(ct));
    return JSON.parse(td.decode(pt));
  }
  function makeCode() {
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const r = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => abc[n % abc.length]).join("");
    return `YF-${r.slice(0,4)}-${r.slice(4,8)}-${r.slice(8,12)}`;
  }

  function normMobile(raw) {
    let m = String(raw || "").replace(/\D/g, "");
    if (m.length === 12 && m.startsWith("91")) m = m.slice(2);
    return m;
  }

  return {
    normMobile,
    getMeta: async () => {
      const meta = await get(K_META);
      if (meta && meta.mobile) return meta;
      const ls = localStorage.getItem("yf_saved_mobile");
      return ls ? { mobile: ls } : null;
    },
    hasVault: async () => !!(await get(K_DATA)),
    isUnlocked: () => !!_key && _active,

    async setup({ mobile, pin, data, allowOverwrite = false }) {
      const m = normMobile(mobile);
      if (m.length < 8) throw new Error("Enter a valid Mobile Number (User ID).");
      if (!/^\d{4,6}$/.test(String(pin))) throw new Error("PIN must be 4 to 6 digits.");

      // Guard: NEVER silently overwrite an existing vault for the same Mobile Number!
      if (!allowOverwrite) {
        const existingMeta = await get(K_META);
        const existingData = await get(K_DATA);
        if (existingData && existingMeta && normMobile(existingMeta.mobile) === m) {
          throw new Error("EXISTING_MOBILE");
        }
      }

      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await derive(`${m}:${pin}`, salt);
      const { iv, ct } = await enc(data, key);
      const now = new Date().toISOString();
      await put({ id: K_DATA, salt: b64(salt), iv, ct, iter: ITER, updatedAt: now });
      await put({ id: K_META, mobile: m, updatedAt: now });
      try { localStorage.setItem("yf_saved_mobile", m); } catch {}

      const code = makeCode();
      const rs = crypto.getRandomValues(new Uint8Array(16));
      const rk = await derive(code.replace(/[^A-Z0-9]/g, ""), rs);
      const wrap = await enc({ pin }, rk);
      await put({ id: K_REC, salt: b64(rs), iv: wrap.iv, ct: wrap.ct });

      _key = key; _salt = salt; _active = true;
      return { mobile: m, recoveryCode: code };
    },

    async unlock(mobile, pin) {
      const m = normMobile(mobile);
      const rec = await get(K_DATA);
      if (!rec) throw new Error("No YashFin OS vault found on this device.");
      const salt = fromB64(rec.salt);
      const key = await derive(`${m}:${pin}`, salt);
      try {
        const data = await dec(rec.iv, rec.ct, key);
        _key = key; _salt = salt; _active = true;
        try { localStorage.setItem("yf_saved_mobile", m); } catch {}
        return data;
      } catch { throw new Error("Wrong PIN. Please try again."); }
    },

    async save(data) {
      if (!_key || !_salt || !_active) throw new Error("Vault is locked.");
      const now = new Date().toISOString();
      data.updatedAt = now;
      const { iv, ct } = await enc(data, _key);
      await put({ id: K_DATA, salt: b64(_salt), iv, ct, iter: ITER, updatedAt: now });
    },

    async resetWithRecovery(code, newPin) {
      if (!/^\d{4,6}$/.test(String(newPin))) throw new Error("PIN must be 4 to 6 digits.");
      const wrap = await get(K_REC), meta = await get(K_META);
      if (!wrap || !meta) throw new Error("No recovery code found.");
      const rk = await derive(String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), fromB64(wrap.salt));
      let oldPin;
      try { oldPin = (await dec(wrap.iv, wrap.ct, rk)).pin; } catch { throw new Error("Invalid recovery code."); }
      const data = await this.unlock(meta.mobile, oldPin);
      const res = await this.setup({ mobile: meta.mobile, pin: newPin, data, allowOverwrite: true });
      return { data, newRecoveryCode: res.recoveryCode };
    },

    /* Face ID / Touch ID / Windows Hello (WebAuthn Platform Authenticator) */
    bioEnvironmentStatus() {
      if (location.protocol === "file:") {
        return { ok: false, reason: "Face ID / Touch ID needs HTTPS (GitHub Pages) or http://localhost — it cannot run from a file:// URL." };
      }
      if (!window.isSecureContext) {
        return { ok: false, reason: "Face ID / Touch ID needs a secure HTTPS site (like GitHub Pages) or localhost on your laptop." };
      }
      if (!window.PublicKeyCredential) {
        return { ok: false, reason: "This browser does not support Face ID / Touch ID unlock. Use your PIN instead." };
      }
      return { ok: true, reason: "" };
    },

    async enrollBiometric(pin) {
      const env = this.bioEnvironmentStatus();
      if (!env.ok) throw new Error(env.reason);
      const meta = await get(K_META);
      if (!meta) throw new Error("Set up your Mobile ID and PIN first.");
      // Verify PIN first so wrong PIN cannot enroll biometrics
      await this.unlock(meta.mobile, pin);

      const avail = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
      if (!avail) throw new Error("No Face ID, Touch ID, or Fingerprint reader is available on this device.");

      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const userId = crypto.getRandomValues(new Uint8Array(16));
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "YashFin OS" },
          user: { id: userId, name: meta.mobile, displayName: `YashFin OS (${meta.mobile})` },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
          timeout: 60000
        }
      });
      if (!cred) throw new Error("Face ID / Touch ID setup was cancelled.");
      await put({ id: K_BIO, enabled: true, credId: b64(cred.rawId), pinB64: b64(te.encode(pin)) });
      return true;
    },

    hasBiometric: async () => {
      const b = await get(K_BIO);
      return !!(b && b.enabled && b.credId && b.pinB64);
    },

    async unlockBiometric() {
      const env = this.bioEnvironmentStatus();
      if (!env.ok) throw new Error(env.reason);
      const b = await get(K_BIO), meta = await get(K_META);
      if (!b || !b.enabled || !meta) throw new Error("Face ID / Touch ID is not enabled on this device.");
      await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [{ type: "public-key", id: fromB64(b.credId) }],
          userVerification: "required",
          timeout: 60000
        }
      });
      return this.unlock(meta.mobile, td.decode(fromB64(b.pinB64)));
    },

    disableBiometric: () => put({ id: K_BIO, enabled: false }),

    async exportEnvelope() {
      const rec = await get(K_DATA), meta = await get(K_META);
      if (!rec) throw new Error("Nothing to export.");
      return { app: "YashFinOS", version: 1, mobile: meta?.mobile || "", salt: rec.salt, iv: rec.iv, ct: rec.ct, iter: rec.iter || ITER, updatedAt: rec.updatedAt || new Date().toISOString() };
    },

    async importEnvelope(env, mobile, pin) {
      const m = String(mobile || env.mobile || "").replace(/\D/g, "");
      const salt = fromB64(env.salt);
      const key = await derive(`${m}:${pin}`, salt);
      let data;
      try { data = await dec(env.iv, env.ct, key); } catch { throw new Error("Mobile ID or PIN did not match this backup."); }
      const now = env.updatedAt || new Date().toISOString();
      await put({ id: K_DATA, salt: env.salt, iv: env.iv, ct: env.ct, iter: env.iter || ITER, updatedAt: now });
      await put({ id: K_META, mobile: m, updatedAt: now });
      _key = key; _salt = salt; _active = true;
      return { data, mobile: m };
    },

    lock() { _key = null; _salt = null; _active = false; },
    async wipe() { this.lock(); await clear(); try { localStorage.removeItem("yf_saved_mobile"); } catch {} }
  };
})();
