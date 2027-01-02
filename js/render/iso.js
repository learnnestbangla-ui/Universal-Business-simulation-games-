/* Office Empire — Adaptive 2.5D isometric world, room & chart renderer */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, SP = OE.sprites, W = OE.world;

  class IsoRenderer {
    constructor(canvas, getState, getUI) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.getState = getState;
      this.getUI = getUI;
      this.zoom = 1; this.panX = 0; this.panY = 0;
      this.quality = 'MEDIUM';
      this.dpr = 1;
      this.autoQuality();
      this.resize();
    }
    autoQuality() {
      const s = this.getState();
      const setting = s && s.settings && s.settings.graphics || 'AUTO';
      if (setting !== 'AUTO') { this.setQuality(setting); return; }
      const mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 2;
      const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
      this.setQuality(mem <= 2 || cores <= 4 ? 'LOW' : mem <= 4 ? 'MEDIUM' : 'HIGH');
      if (s && s.settings) s.settings.quality = this.quality;
    }
    setQuality(q) {
      this.quality = q;
      this.dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        q === 'LOW' ? 1 : q === 'MEDIUM' ? 1.25 : 1.75);
      if (this.canvas) this.resize();
    }
    resize() {
      if (!this.canvas || typeof window === 'undefined') return;
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.w = w; this.h = h;
    }
    getMetrics() {
      const s = this.getState();
      const base = Math.min(this.w / 17, this.h / 9.2);
      const tw = Math.max(28, base * this.zoom);
      const th = tw * 0.5;
      const ox = this.w * 0.5 + this.panX;
      const oy = this.h * 0.46 + this.panY - (C.GRID_H * th * 0.5 - th);
      return { tw, th, ox, oy };
    }
    screenToTile(px, py) {
      const { tw, th, ox, oy } = this.getMetrics();
      const dx = (px - ox) / (tw / 2), dy = (py - oy) / (th / 2);
      return { x: Math.floor((dx + dy) / 2), y: Math.floor((dy - dx) / 2) };
    }
    tileToScreen(x, y, z) {
      const { tw, th, ox, oy } = this.getMetrics();
      return SP.isoToScreen(x, y, z || 0, tw, th, ox, oy);
    }
    draw() {
      const ctx = this.ctx, s = this.getState(), ui = this.getUI();
      if (!s || !ctx) return;
      const q = this.quality;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      // Sky / ambient gradient
      const bg = ctx.createLinearGradient(0, 0, 0, this.h);
      bg.addColorStop(0, '#6cc8ff'); bg.addColorStop(.45, '#bde9ff'); bg.addColorStop(1, '#e6f7ff');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, this.w, this.h);
      const { tw, th, ox, oy } = this.getMetrics();
      const t = s.clock.elapsed;

      // City base plate
      const center = SP.isoToScreen(C.GRID_W / 2, C.GRID_H / 2, 0, tw, th, ox, oy);
      SP.isoBox(ctx, center.sx, center.sy + th * 2, tw, th, C.GRID_W + 2, C.GRID_H + 2, 12, '#e9f2f8', '#c2d3df', '#a9bfce');

      // Tiles
      for (let y = 0; y < C.GRID_H; y++) {
        for (let x = 0; x < C.GRID_W; x++) {
          const p = SP.isoToScreen(x + .5, y + .5, 0, tw, th, ox, oy);
          const road = x === 0 || y === 0 || x === 7 || y === 7;
          let fill = road ? '#4c5464' : ((x + y) % 2 ? '#79d489' : '#6ec97e');
          if (x >= 2 && x <= 6 && y >= 2 && y <= 6) fill = ((x + y) % 2 ? '#e7eef4' : '#dce6ee');
          SP.diamond(ctx, p.sx, p.sy, tw + .4, th + .4, fill);
          if (road) {
            ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, tw / 28);
            if (x === 7 || y === 7) {
              ctx.beginPath(); ctx.moveTo(p.sx - tw * .18, p.sy - th * .18); ctx.lineTo(p.sx + tw * .18, p.sy + th * .18); ctx.stroke();
            }
          }
          if (!road && q !== 'LOW' && (x * 7 + y * 13) % 11 === 0) {
            SP.tree(ctx, p.sx, p.sy, tw / 56);
          }
        }
      }
      // Plaza fountain at (3.5, 3.5)
      const fp = SP.isoToScreen(3.5, 3.5, 0, tw, th, ox, oy);
      SP.diamond(ctx, fp.sx, fp.sy, tw * 2.2, th * 2.2, '#d8e6f0', '#a8c4d8');
      if (q !== 'LOW') {
        SP.isoBox(ctx, fp.sx, fp.sy, tw, th, 1, 1, tw * .12, '#67d3ff', '#c6d5e2', '#a4bbcf');
        ctx.fillStyle = '#8ce6ff'; ctx.beginPath(); ctx.ellipse(fp.sx, fp.sy - tw * .12, tw * .4, th * .4, 0, 0, 7); ctx.fill();
      }

      // Placement ghost
      const pl = s.world.placement;
      if (pl && pl.type) {
        const check = W.canPlaceBuilding(s, pl.type, pl.x, pl.y);
        const p = SP.isoToScreen(pl.x + 1, pl.y + 1, 0, tw, th, ox, oy);
        SP.diamond(ctx, p.sx, p.sy, tw * 2.5, th * 2.5, check.ok ? 'rgba(47,196,86,.45)' : 'rgba(229,72,72,.45)', check.ok ? '#2fc456' : '#e54848', 3);
      }

      // Buildings (painter's order)
      const sorted = s.world.buildings.slice().sort((a, b) => (a.x + a.y) - (b.x + b.y));
      for (const b of sorted) {
        if (b.district !== s.world.district) continue;
        const p = SP.isoToScreen(b.x + 1, b.y + 1, 0, tw, th, ox, oy);
        SP.drawBuilding(ctx, b, ox, oy, tw, th, t, ui.selectedBuilding === b.id, q);
        if (q !== 'LOW' && b.built) {
          // small characters near entrance
          for (let i = 0; i < Math.min(3, s.employees.length); i++) {
            const e = s.employees[i];
            const bx = p.sx + (i - 1) * tw * .3 + Math.sin(t * .6 + i * 2) * tw * .25;
            const by = p.sy + th * 1.05 + Math.cos(t * .5 + i) * th * .2;
            SP.person(ctx, bx, by, tw / 62, { suit: i % 2 ? '#e54848' : '#1f63d6', gender: e.gender, hair: e.gender === 'F' ? '#4a2f22' : '#2d231d' }, t * 5 + i, i % 2 ? 1 : -1);
          }
        }
      }

      // Vehicles on road
      if (q !== 'LOW') {
        const cars = [
          { x: 2.2, y: .5, c: '#e54848', f: false }, { x: 5.6, y: 7.4, c: '#ffc83d', f: true },
          { x: 10.5, y: .5, c: '#2f82f0', f: true }, { x: .5, y: 9.2, c: '#2fc456', f: false }
        ];
        cars.forEach((c, i) => {
          const px = ((c.x + t * (i % 2 ? -.35 : .35)) % 13 + 13) % 13;
          const p = SP.isoToScreen(px, c.y, 0, tw, th, ox, oy);
          SP.car(ctx, p.sx, p.sy, tw / 62, c.c, c.f);
        });
      }
      // Locked district hint
      ctx.save();
      ctx.fillStyle = 'rgba(11,29,77,.72)';
      ctx.beginPath(); ctx.roundRect(this.w - 13 * C.GRID_W * 0, 0, 0, 0, 0); ctx.restore();
    }
  }

  function drawMinimap(canvas, state) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#55c47a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#465062'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, h * .18); ctx.lineTo(w, h * .18); ctx.moveTo(w * .18, 0); ctx.lineTo(w * .18, h); ctx.stroke();
    for (const b of state.world.buildings) {
      ctx.fillStyle = b.built ? '#f2f6fa' : '#f2b429';
      ctx.strokeStyle = '#1f63d6'; ctx.lineWidth = 1.5;
      ctx.fillRect(w * (b.x / C.GRID_W) + 2, h * (b.y / C.GRID_H) + 2, w * .16, h * .16);
      ctx.strokeRect(w * (b.x / C.GRID_W) + 2, h * (b.y / C.GRID_H) + 2, w * .16, h * .16);
    }
    ctx.fillStyle = '#48b8e8'; ctx.beginPath(); ctx.arc(w * .28, h * .28, 4, 0, 7); ctx.fill();
  }

  // Interior room editor renderer
  function drawRoom(canvas, state, roomId, ui) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.clientWidth || 400, h = canvas.clientHeight || 260;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1b4b9e'); bg.addColorStop(1, '#0e2a63');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const room = state.rooms.find(r => r.id === roomId);
    if (!room) return;
    const tw = Math.min(w / 11, h / 6.5), th = tw * .5;
    const ox = w * .5, oy = h * .2;
    const p00 = SP.isoToScreen(0, 0, 0, tw, th, ox, oy);
    // floor slab
    SP.isoBox(ctx, SP.isoToScreen(C.ROOM_GRID_W / 2, C.ROOM_GRID_H / 2, 0, tw, th, ox, oy).sx,
      SP.isoToScreen(C.ROOM_GRID_W / 2, C.ROOM_GRID_H / 2, 0, tw, th, ox, oy).sy, tw, th,
      C.ROOM_GRID_W, C.ROOM_GRID_H, 8, '#f0e2cf', '#d3c2ae', '#c2b09b', '#8fa9c4');
    // grid tiles
    for (let y = 0; y < C.ROOM_GRID_H; y++) for (let x = 0; x < C.ROOM_GRID_W; x++) {
      const p = SP.isoToScreen(x + .5, y + .5, 0, tw, th, ox, oy);
      SP.diamond(ctx, p.sx, p.sy, tw, th, (x + y) % 2 ? '#f2e6d5' : '#e8dac6', 'rgba(120,140,160,.35)', .7);
    }
    // back walls
    ctx.fillStyle = '#dce8f2'; ctx.strokeStyle = '#8eb6d8'; ctx.lineWidth = 1.5;
    const wallH = tw * 1.25;
    const a = SP.isoToScreen(0, 0, 0, tw, th, ox, oy);
    const b = SP.isoToScreen(C.ROOM_GRID_W, 0, 0, tw, th, ox, oy);
    const c = SP.isoToScreen(0, C.ROOM_GRID_H, 0, tw, th, ox, oy);
    ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.lineTo(b.sx, b.sy - wallH); ctx.lineTo(a.sx, a.sy - wallH); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c4d6e6';
    ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(c.sx, c.sy); ctx.lineTo(c.sx, c.sy - wallH); ctx.lineTo(a.sx, a.sy - wallH); ctx.closePath(); ctx.fill(); ctx.stroke();
    // blue glass windows
    ctx.fillStyle = 'rgba(94,202,255,.75)';
    for (let i = 1; i < 4; i++) {
      const w1 = SP.isoToScreen(i * 1.8, 0, wallH * .35, tw, th, ox, oy);
      ctx.fillRect(w1.sx - tw * .4, w1.sy - wallH * .25, tw * .8, wallH * .45);
    }
    // placement preview
    if (ui.roomPlace && ui.roomPlace.item) {
      const ok = W.furnitureFits(state, room, ui.roomPlace.item, ui.roomPlace.x, ui.roomPlace.y, ui.roomPlace.rot || 0);
      const def = C.FURNITURE.find(f => f.id === ui.roomPlace.item);
      for (let dy = 0; dy < def.size; dy++) for (let dx = 0; dx < def.size; dx++) {
        const p = SP.isoToScreen(ui.roomPlace.x + dx + .5, ui.roomPlace.y + dy + .5, 0, tw, th, ox, oy);
        SP.diamond(ctx, p.sx, p.sy, tw, th, ok ? 'rgba(47,196,86,.5)' : 'rgba(229,72,72,.5)', ok ? '#2fc456' : '#e54848', 2);
      }
    }
    // furniture & employees sorted by depth
    const items = [];
    for (const f of room.furniture) items.push({ depth: f.x + f.y, kind: 'f', obj: f });
    for (const eid of room.employees) {
      const e = state.employees.find(z => z.id === eid);
      if (e) items.push({ depth: e.x + e.y, kind: 'e', obj: e });
    }
    items.sort((i, j) => i.depth - j.depth);
    for (const it of items) {
      if (it.kind === 'f') {
        const p = SP.isoToScreen(it.obj.x + .5, it.obj.y + .5, 0, tw, th, ox, oy);
        SP.drawFurnitureIso(ctx, it.obj.type, p.sx, p.sy, tw / 32, it.obj.rot);
      } else {
        const p = SP.isoToScreen(it.obj.x + .5, it.obj.y + .5, 0, tw, th, ox, oy);
        SP.person(ctx, p.sx, p.sy, tw / 40, { suit: it.obj.dept === 'designers' ? '#e85a9a' : '#1f63d6', gender: it.obj.gender, hair: it.obj.gender === 'F' ? '#6d3c22' : '#2b2320' },
          state.clock.elapsed * (it.obj.fsm === 'walking' ? 8 : 2), 1);
      }
    }
    // floating speech bubble for unmet requirements
    const reqs = W.facilityRequirements(state, room).filter(r => r.have < r.need);
    if (reqs.length) {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#e54848'; ctx.lineWidth = 2;
      const bx = w - Math.min(w * .45, 190), by = 12;
      ctx.beginPath(); ctx.roundRect(bx, by, Math.min(w * .43, 180), 34, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c62828'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('😠 We need ' + reqs[0].label, bx + 8, by + 21);
    }
  }

  function drawChart(canvas, data) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 90;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#eaf7ff'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#bddff7'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, h * i / 4); ctx.lineTo(w, h * i / 4); ctx.stroke(); }
    const rows = data.length ? data : [{ income: 0, expense: 0 }, { income: 0, expense: 0 }];
    const max = Math.max(1, ...rows.map(r => r.income));
    const bw = Math.min(22, w / (rows.length * 2.4));
    rows.forEach((r, i) => {
      const x = (i + .5) * w / rows.length;
      const bh = (r.income / max) * (h - 16);
      const g = ctx.createLinearGradient(0, h - bh, 0, h);
      g.addColorStop(0, '#59e57f'); g.addColorStop(1, '#1fa642');
      ctx.fillStyle = g; ctx.fillRect(x - bw / 2, h - bh - 4, bw, bh);
    });
  }

  OE.iso = { IsoRenderer, drawMinimap, drawRoom, drawChart };
})(typeof globalThis !== 'undefined' ? globalThis : this);
