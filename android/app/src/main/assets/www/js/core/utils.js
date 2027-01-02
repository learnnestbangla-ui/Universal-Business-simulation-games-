/* Office Empire — Core utilities (offline, dependency-free) */
(function (OE) {
  'use strict';
  // Global namespace alias: every module attaches its subsystem to OE (= window in browser).
  if (!OE.OE) OE.OE = OE;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function uid(prefix) { return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e9).toString(36); }
  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }
  function makeRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296); };
  }
  function fmtMoney(n) {
    n = Math.floor(Number(n) || 0);
    const neg = n < 0; n = Math.abs(n);
    let out;
    if (n >= 1e9) out = (n / 1e9).toFixed(2).replace(/\.00$/, '') + 'B';
    else if (n >= 1e6) out = (n / 1e6).toFixed(2).replace(/\.00$/, '') + 'M';
    else if (n >= 1e4) out = (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    else out = n.toLocaleString('en-US');
    return (neg ? '-$' : '$') + out;
  }
  function fmtNum(n) { return Math.floor(Number(n) || 0).toLocaleString('en-US'); }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.ceil(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h > 0 ? h + 'h ' + String(m).padStart(2, '0') + 'm' : m > 0 ? m + 'm ' + String(s).padStart(2, '0') + 's' : s + 's';
  }
  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

  class EventBus {
    constructor() { this.map = {}; }
    on(evt, fn) { (this.map[evt] = this.map[evt] || []).push(fn); return () => this.off(evt, fn); }
    off(evt, fn) { this.map[evt] = (this.map[evt] || []).filter(f => f !== fn); }
    emit(evt, payload) { (this.map[evt] || []).slice().forEach(fn => { try { fn(payload); } catch (e) { console.error('[OE bus]', evt, e); } }); }
  }

  // Simple deterministic A* over a grid with walkability callback
  function findPath(start, goal, width, height, walkable) {
    const key = (x, y) => y * width + x;
    const sk = key(start.x, start.y), gk = key(goal.x, goal.y);
    if (sk === gk) return [start];
    if (!walkable(goal.x, goal.y)) return null;
    const open = [{ x: start.x, y: start.y, g: 0, f: Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y) }];
    const came = {}, gScore = {}; gScore[sk] = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let guard = 0;
    while (open.length && guard++ < 4000) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      const cur = open.splice(bi, 1)[0], ck = key(cur.x, cur.y);
      if (ck === gk) {
        const path = [{ x: cur.x, y: cur.y }]; let k = ck;
        while (came[k] !== undefined) { k = came[k]; path.push({ x: k % width, y: Math.floor(k / width) }); }
        return path.reverse();
      }
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || !walkable(nx, ny)) continue;
        const nk = key(nx, ny), ng = cur.g + 1;
        if (gScore[nk] === undefined || ng < gScore[nk]) {
          gScore[nk] = ng; came[nk] = ck;
          open.push({ x: nx, y: ny, g: ng, f: ng + Math.abs(goal.x - nx) + Math.abs(goal.y - ny) });
        }
      }
    }
    return null;
  }

  OE.util = { clamp, lerp, randInt, pick, uid, hash32, makeRng, fmtMoney, fmtNum, fmtDuration, deepClone, EventBus, findPath };
})(typeof globalThis !== 'undefined' ? globalThis : this);
