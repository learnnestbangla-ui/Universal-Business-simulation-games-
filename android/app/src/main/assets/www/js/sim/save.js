/* Office Empire — Versioned local save system with atomic writes & recovery */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, S = OE.state;

  let storage = null;
  function getStorage() {
    if (storage) return storage;
    try { if (typeof localStorage !== 'undefined') { localStorage.setItem('oe_probe', '1'); localStorage.removeItem('oe_probe'); return localStorage; } } catch (e) {}
    const mem = {};
    storage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; }, key: i => Object.keys(mem)[i] || null, get length() { return Object.keys(mem).length; } };
    return storage;
  }
  function setStorage(s) { storage = s; }
  const KEY = (slot, bak) => 'oe_slot_' + slot + (bak ? '_bak' : '');

  function envelope(state, slot) {
    const payload = JSON.stringify(state);
    return JSON.stringify({
      magic: 'OFFICE_EMPIRE_SAVE', version: C.VERSION, slot, savedAt: Date.now(),
      checksum: U.hash32(payload), payload
    });
  }
  function validate(str) {
    try {
      const env = JSON.parse(str);
      if (!env || env.magic !== 'OFFICE_EMPIRE_SAVE' || env.version > C.VERSION) return { ok: false, reason: 'Incompatible or invalid save header' };
      if (U.hash32(env.payload) !== env.checksum) return { ok: false, reason: 'Checksum mismatch' };
      const state = JSON.parse(env.payload);
      if (!state || !state.player || !state.world || !Array.isArray(state.companies) || !Array.isArray(state.rooms)) return { ok: false, reason: 'Corrupted save payload' };
      return { ok: true, state, savedAt: env.savedAt };
    } catch (e) { return { ok: false, reason: 'Unreadable save data' }; }
  }
  function writeSlot(state, slot, isBackupOfExisting) {
    const st = getStorage();
    slot = slot || state.settings.saveSlot || 1;
    const data = envelope(state, slot);
    try {
      if (isBackupOfExisting) {
        const prev = st.getItem(KEY(slot));
        if (prev) st.setItem(KEY(slot, true), prev);
      }
      st.setItem(KEY(slot), data);
      state.savedAt = Date.now();
      state.clock.lastWall = state.savedAt;
      state.stats.saveCount = (state.stats.saveCount || 0) + 1;
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'Storage full or unavailable' }; }
  }
  function save(state, opts) {
    opts = opts || {};
    const slot = opts.slot || state.settings.saveSlot || 1;
    const existing = getStorage().getItem(KEY(slot));
    const r = writeSlot(state, slot, !!existing || opts.backup);
    if (r.ok && opts.backup && !existing) getStorage().setItem(KEY(slot, true), envelope(state, slot));
    if (r.ok && !opts.silent) OE.bus.emit('saved', { slot, at: state.savedAt });
    return r;
  }
  function load(slot, allowRecovery) {
    const st = getStorage();
    slot = slot || 1;
    const primary = st.getItem(KEY(slot));
    const bak = st.getItem(KEY(slot, true));
    let primaryRes = primary ? validate(primary) : { ok: false, reason: 'No save in this slot' };
    if (primaryRes.ok) return { ok: true, state: primaryRes.state, savedAt: primaryRes.savedAt, recovered: false };
    if (bak && allowRecovery !== false) {
      const bakRes = validate(bak);
      if (bakRes.ok) {
        st.setItem(KEY(slot), bak);
        return { ok: true, state: bakRes.state, savedAt: bakRes.savedAt, recovered: true, note: 'Recovered from backup save' };
      }
    }
    return { ok: false, reason: primaryRes.reason, recovered: false };
  }
  function hasSlot(slot) { return !!getStorage().getItem(KEY(slot)); }
  function deleteSlot(slot) { const st = getStorage(); st.removeItem(KEY(slot)); st.removeItem(KEY(slot, true)); }
  function listSlots() {
    const out = [];
    for (let i = 1; i <= 3; i++) {
      const r = load(i, false);
      out.push({ slot: i, exists: r.ok, level: r.ok ? r.state.player.level : 0, money: r.ok ? r.state.player.money : 0, savedAt: r.ok ? r.savedAt : null });
    }
    return out;
  }
  function normalize(state) {
    // Migrate older saves by merging defaults for missing fields
    const base = S.createNewGame();
    function merge(dst, src) {
      for (const k of Object.keys(src)) {
        if (dst[k] === undefined || dst[k] === null) dst[k] = src[k];
        else if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && typeof dst[k] === 'object' && !Array.isArray(dst[k])) merge(dst[k], src[k]);
      }
      return dst;
    }
    return merge(state, base);
  }
  function applyOfflineEarnings(state, wallNow) {
    const elapsed = Math.max(0, Math.min(8 * 3600, (wallNow - (state.savedAt || wallNow)) / 1000));
    if (elapsed < 60) return null;
    const rates = E.computeRates(state);
    const mult = E.researchBonus(state, 'office_automation') ? 0.9 : 0.6;
    const amount = Math.round(Math.max(0, rates.gross * elapsed * mult));
    if (amount > 0) {
      E.credit(state, amount, 'Offline earnings', 'offline');
      state.player.energy = state.player.maxEnergy;
      state.clock.elapsed += Math.min(elapsed, 3600);
      state.clock.lastWall = wallNow;
      return { seconds: Math.round(elapsed), amount };
    }
    return null;
  }
  function loadGame(slot) {
    const r = load(slot);
    if (!r.ok) return r;
    const state = normalize(r.state);
    const offline = applyOfflineEarnings(state, Date.now());
    return { ok: true, state, recovered: r.recovered, note: r.note, offline };
  }

  OE.save = { setStorage, getStorage, save, load, loadGame, hasSlot, deleteSlot, listSlots, validate, normalize, applyOfflineEarnings };
})(typeof globalThis !== 'undefined' ? globalThis : this);
