/* Office Empire — Original procedural 2.5D isometric art & vector portraits */
(function (OE) {
  'use strict';
  const U = OE.util;

  function isoToScreen(x, y, z, tw, th, ox, oy) {
    return { sx: ox + (x - y) * tw / 2, sy: oy + (x + y) * th / 2 - z };
  }
  function diamond(ctx, sx, sy, tw, th, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - th / 2); ctx.lineTo(sx + tw / 2, sy);
    ctx.lineTo(sx, sy + th / 2); ctx.lineTo(sx - tw / 2, sy); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  // Isometric box anchored at ground-center (sx, sy) with width w and depth d in tile units and height h px
  function isoBox(ctx, sx, sy, tw, th, bw, bd, h, top, left, right, stroke) {
    const w = bw, d = bd;
    const hw = tw / 2, hh = th / 2;
    const pN = { x: sx, y: sy - hh * (w + d) / 2 };
    const pE = { x: sx + hw * (w + d) / 2, y: sy + hh * (w - d) / 2 };
    const pS = { x: sx, y: sy + hh * (w + d) / 2 };
    const pW = { x: sx - hw * (w + d) / 2, y: sy + hh * (d - w) / 2 };
    const u = (p, dy) => ({ x: p.x, y: p.y - h });
    const n = u(pN), e = u(pE), s = u(pS), wn = u(pW);
    // left face (W-S)
    ctx.beginPath(); ctx.moveTo(wn.x, wn.y); ctx.lineTo(s.x, s.y); ctx.lineTo(pS.x, pS.y); ctx.lineTo(pW.x, pW.y); ctx.closePath();
    ctx.fillStyle = left; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    // right face (S-E)
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.lineTo(pE.x, pE.y); ctx.lineTo(pS.x, pS.y); ctx.closePath();
    ctx.fillStyle = right; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    // top face
    ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(e.x, e.y); ctx.lineTo(s.x, s.y); ctx.lineTo(wn.x, wn.y); ctx.closePath();
    ctx.fillStyle = top; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    return { pN, pE, pS, pW, n, e, s, w };
  }

  function shadow(ctx, sx, sy, rx, ry, a) {
    ctx.save(); ctx.globalAlpha = a || 0.22;
    ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0a1a3a'; ctx.fill(); ctx.restore();
  }

  function tree(ctx, sx, sy, sc) {
    sc = sc || 1;
    shadow(ctx, sx, sy + 2 * sc, 11 * sc, 5 * sc, .22);
    ctx.fillStyle = '#7a5638'; ctx.fillRect(sx - 2 * sc, sy - 14 * sc, 4 * sc, 15 * sc);
    const layers = [['#2f8f4e', 15, -16], ['#3da85c', 13, -24], ['#57c86f', 9, -32]];
    for (const [c, r, y] of layers) {
      ctx.beginPath(); ctx.moveTo(sx, sy + (y - r) * sc);
      ctx.lineTo(sx + r * sc, sy + y * sc); ctx.lineTo(sx, sy + (y + r * .65) * sc); ctx.lineTo(sx - r * sc, sy + y * sc);
      ctx.closePath(); ctx.fillStyle = c; ctx.fill();
    }
  }

  function car(ctx, sx, sy, sc, color, flip) {
    sc = sc || 1; color = color || '#e54848';
    ctx.save(); ctx.translate(sx, sy); if (flip) ctx.scale(-1, 1);
    shadow(ctx, 0, 3 * sc, 18 * sc, 7 * sc, .28);
    ctx.fillStyle = shade(color, -20); ctx.fillRect(-16 * sc, -10 * sc, 32 * sc, 10 * sc);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(-13 * sc, -10 * sc); ctx.lineTo(-8 * sc, -19 * sc); ctx.lineTo(7 * sc, -19 * sc); ctx.lineTo(13 * sc, -10 * sc); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#bfeaff'; ctx.beginPath();
    ctx.moveTo(-9 * sc, -11 * sc); ctx.lineTo(-6 * sc, -17 * sc); ctx.lineTo(5 * sc, -17 * sc); ctx.lineTo(9 * sc, -11 * sc); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#26303d';
    ctx.beginPath(); ctx.arc(-9 * sc, 0, 3.5 * sc, 0, 7); ctx.arc(9 * sc, 0, 3.5 * sc, 0, 7); ctx.fill();
    ctx.restore();
  }

  function person(ctx, sx, sy, sc, colors, phase, facing) {
    sc = sc || 1;
    const suit = colors && colors.suit || '#2654a8';
    const skin = colors && colors.skin || '#f4c7a1';
    const hair = colors && colors.hair || '#3a271c';
    const bob = Math.sin(phase || 0) * 1.5 * sc;
    shadow(ctx, sx, sy + 1 * sc, 6 * sc, 3 * sc, .28);
    // legs
    ctx.fillStyle = '#24324a';
    ctx.fillRect(sx - 3 * sc + bob, sy - 8 * sc, 2.6 * sc, 8 * sc);
    ctx.fillRect(sx + .6 * sc - bob, sy - 8 * sc, 2.6 * sc, 8 * sc);
    // torso
    ctx.fillStyle = suit;
    ctx.beginPath(); ctx.roundRect(sx - 5 * sc, sy - 19 * sc, 10 * sc, 12 * sc, 2 * sc); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath();
    ctx.moveTo(sx - 1.5 * sc, sy - 19 * sc); ctx.lineTo(sx + 1.5 * sc, sy - 19 * sc); ctx.lineTo(sx, sy - 13 * sc); ctx.closePath(); ctx.fill();
    // head
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(sx, sy - 23 * sc, 4.4 * sc, 0, 7); ctx.fill();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(sx, sy - 24.5 * sc, 4.5 * sc, Math.PI, 0); ctx.fill();
    if (colors && colors.gender === 'F') {
      ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(sx - 4 * sc, sy - 22 * sc, 1.8 * sc, 4.5 * sc, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(sx + 4 * sc, sy - 22 * sc, 1.8 * sc, 4.5 * sc, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#22303f';
    const ex = (facing === -1 ? -1 : 1) * 1.4 * sc;
    ctx.fillRect(sx - 2.2 * sc + ex, sy - 23 * sc, 1 * sc, 1 * sc);
    ctx.fillRect(sx + 1.2 * sc + ex, sy - 23 * sc, 1 * sc, 1 * sc);
  }

  function shade(hex, amt) {
    const c = hex.replace('#', '');
    const n = parseInt(c.length === 3 ? c.split('').map(x => x + x).join('') : c, 16);
    const r = U.clamp(((n >> 16) & 255) + amt, 0, 255);
    const g = U.clamp(((n >> 8) & 255) + amt, 0, 255);
    const b = U.clamp((n & 255) + amt, 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawFurnitureIso(ctx, type, sx, sy, sc, rot) {
    sc = sc || 1;
    const def = OE.config.FURNITURE.find(f => f.id === type) || { color: '#a46b3f', tag: 'Desk' };
    shadow(ctx, sx, sy + 3 * sc, 13 * sc, 6 * sc, .18);
    if (def.tag === 'Desk' || def.tag === 'Table') {
      isoBox(ctx, sx, sy - 2 * sc, 24 * sc, 12 * sc, 1, 1, 11 * sc, shade(def.color, 30), def.color, shade(def.color, -25), '#6a4a2b');
      // legs
      ctx.fillStyle = shade(def.color, -48);
      ctx.fillRect(sx - 11 * sc, sy - 2 * sc, 2 * sc, 8 * sc);
      ctx.fillRect(sx + 9 * sc, sy - 2 * sc, 2 * sc, 8 * sc);
      if (def.tag === 'Desk') {
        // monitor
        isoBox(ctx, sx + 1 * sc, sy - 13 * sc, 10 * sc, 5 * sc, 1, .5, 9 * sc, '#e8f4ff', '#2b3a4d', '#1c2736', '#a9c8e2');
        ctx.fillStyle = '#5ec8ff'; ctx.fillRect(sx - 2 * sc, sy - 24 * sc, 7 * sc, 5 * sc);
      }
    } else if (def.tag === 'Seat') {
      isoBox(ctx, sx, sy - 1 * sc, 11 * sc, 6 * sc, 1, 1, 8 * sc, shade(def.color, 20), def.color, shade(def.color, -25));
      isoBox(ctx, sx - 2 * sc, sy - 8 * sc, 10 * sc, 3 * sc, .8, .2, 12 * sc, shade(def.color, 30), def.color, shade(def.color, -20));
    } else if (type === 'plant') {
      ctx.fillStyle = '#d98a54'; ctx.fillRect(sx - 4 * sc, sy - 8 * sc, 8 * sc, 9 * sc);
      ctx.fillStyle = '#2f9d52';
      for (let i = 0; i < 5; i++) {
        const a = i * 1.25;
        ctx.beginPath(); ctx.ellipse(sx + Math.cos(a) * 5 * sc, sy - (14 + (i % 2) * 4) * sc, 5 * sc, 3 * sc, a, 0, 7); ctx.fill();
      }
    } else if (type === 'fountain') {
      isoBox(ctx, sx, sy, 17 * sc, 9 * sc, 1, 1, 6 * sc, '#5dc9f2', '#c9d4de', '#a5b6c6');
      ctx.fillStyle = '#7fe0ff'; ctx.beginPath(); ctx.ellipse(sx, sy - 8 * sc, 7 * sc, 3.5 * sc, 0, 0, 7); ctx.fill();
    } else if (def.tag === 'Equip') {
      isoBox(ctx, sx, sy - 2 * sc, 14 * sc, 8 * sc, 1, 1, 13 * sc, shade(def.color, 25), def.color, shade(def.color, -25), '#5a6b7d');
      ctx.fillStyle = '#7ccdf5'; ctx.fillRect(sx - 3 * sc, sy - 17 * sc, 6 * sc, 2 * sc);
    } else if (type === 'gold_trophy') {
      ctx.fillStyle = '#ffc83d'; ctx.beginPath(); ctx.arc(sx, sy - 12 * sc, 5 * sc, 0, 7); ctx.fill();
      ctx.fillRect(sx - 1.5 * sc, sy - 7 * sc, 3 * sc, 5 * sc); ctx.fillRect(sx - 4 * sc, sy - 2 * sc, 8 * sc, 2 * sc);
    } else {
      isoBox(ctx, sx, sy - 2 * sc, 11 * sc, 6 * sc, 1, 1, 11 * sc, shade(def.color, 25), def.color, shade(def.color, -25));
    }
  }

  // Cutaway isometric office building with glass walls & interior activity
  function drawBuilding(ctx, b, ox, oy, tw, th, t, selected, q) {
    const def = OE.config.BUILDINGS.find(x => x.id === b.type) || OE.config.BUILDINGS[0];
    const p = isoToScreen(b.x + 1, b.y + 1, 0, tw, th, ox, oy);
    const size = 2.0;
    const floors = Math.min(4, b.level);
    const fh = (q === 'LOW' ? 26 : 32) * (tw / 56);
    if (!b.built) {
      // construction site + crane
      isoBox(ctx, p.sx, p.sy, tw, th, size, size, 6, '#c79c6d', '#b2865c', '#9c724c');
      ctx.strokeStyle = '#f2b429'; ctx.lineWidth = Math.max(2, tw / 22);
      ctx.beginPath(); ctx.moveTo(p.sx, p.sy - 10); ctx.lineTo(p.sx, p.sy - 90); ctx.lineTo(p.sx + 55, p.sy - 80); ctx.stroke();
      const pct = Math.round(100 * (1 - (b.constructionEnds - t) / Math.max(1, b.constructionEnds - b.constructionStart)));
      ctx.fillStyle = '#102c6a'; ctx.fillRect(p.sx - 34, p.sy - 22, 68, 16);
      ctx.fillStyle = '#ffc83d'; ctx.font = 'bold ' + Math.max(9, tw / 4) + 'px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Building ' + U.clamp(pct, 0, 100) + '%', p.sx, p.sy - 10);
      return;
    }
    shadow(ctx, p.sx, p.sy + th * .3, tw * 1.5, th * 1.1, .25);
    // plinth
    isoBox(ctx, p.sx, p.sy, tw, th, size + .35, size + .35, 6, '#e0e7ee', '#c4cfd9', '#aebcc9');
    for (let f = 0; f < floors; f++) {
      const baseZ = 6 + f * fh;
      const py = p.sy - baseZ;
      // floor slab
      isoBox(ctx, p.sx, py, tw, th, size, size, fh,
        f === floors - 1 ? shade(def.color, 28) : '#e9eef4',
        f === floors - 1 ? def.color : '#cbd7e4',
        f === floors - 1 ? shade(def.color, -25) : '#aebfd2', '#7d95ae');
      // glass window bands on visible faces
      if (q !== 'LOW') {
        ctx.fillStyle = 'rgba(95,200,255,.65)';
        for (let i = 0; i < 3; i++) {
          const wx = p.sx - tw * (0.75 - i * 0.28), wy = py + th * (0.25 + i * 0.28) - fh * .65;
          ctx.beginPath(); ctx.moveTo(wx, wy - th * .22); ctx.lineTo(wx + tw * .2, wy - th * .11);
          ctx.lineTo(wx + tw * .2, wy + fh * .45 - th * .11); ctx.lineTo(wx, wy + fh * .45 - th * .22); ctx.closePath(); ctx.fill();
        }
        for (let i = 0; i < 3; i++) {
          const wx = p.sx + tw * (0.05 + i * 0.28), wy = py + th * (0.95 - i * 0.28) - fh * .65;
          ctx.beginPath(); ctx.moveTo(wx, wy - th * .22); ctx.lineTo(wx + tw * .2, wy - th * .33);
          ctx.lineTo(wx + tw * .2, wy + fh * .45 - th * .33); ctx.lineTo(wx, wy + fh * .45 - th * .22); ctx.closePath(); ctx.fill();
        }
      }
    }
    const topY = p.sy - (6 + floors * fh);
    // roof details
    ctx.fillStyle = def.accent;
    ctx.beginPath(); ctx.ellipse(p.sx, topY - th * .6, tw * .35, th * .22, 0, 0, 7); ctx.fill();
    // sign board
    ctx.save();
    ctx.fillStyle = '#0c2350'; ctx.strokeStyle = '#ffc83d'; ctx.lineWidth = 1.5;
    const bw = tw * 1.1, bh = Math.max(14, tw * .3);
    ctx.beginPath(); ctx.roundRect(p.sx - bw / 2, topY - bh - 4, bw, bh, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe07a'; ctx.font = 'bold ' + Math.max(8, tw * .2) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Office Empire', p.sx, topY - 4 - bh / 2);
    ctx.restore();
    if (selected) {
      ctx.save(); ctx.strokeStyle = '#ffd644'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
      diamond(ctx, p.sx, p.sy + th * .4, tw * 2.6, th * 2.6, null, '#ffd644', 3);
      ctx.restore();
    }
  }

  // Inline SVG portrait matching reference character cards
  function portraitSVG(emp) {
    const female = emp.gender === 'F';
    const hair = female ? (emp.name.length % 2 ? '#a34d27' : '#4a2f22') : (emp.name.length % 2 ? '#2d231d' : '#5c3b25');
    const suit = ['#1f3e78', '#2b5aa8', '#1c4f91', '#324a6e'][emp.name.charCodeAt(0) % 4];
    const skin = ['#f3c9a4', '#e8b68b', '#f7d6b5'][emp.name.charCodeAt(1) % 3];
    const hairBack = female
      ? '<path d="M8 32 Q8 8 32 8 Q56 8 56 32 L58 64 L6 64 Z" fill="' + hair + '"/>'
      : '';
    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8f0ff"/><stop offset="1" stop-color="#8ec6f2"/></linearGradient></defs>' +
      '<rect width="64" height="64" fill="url(#bg)"/>' + hairBack +
      '<path d="M8 64 Q10 46 32 46 Q54 46 56 64 Z" fill="' + suit + '"/>' +
      '<path d="M27 46 L37 46 L32 56 Z" fill="#fff"/>' +
      '<path d="M30 48 L34 48 L33 54 L31 54 Z" fill="#e54848"/>' +
      '<rect x="28" y="40" width="8" height="9" rx="3" fill="' + skin + '"/>' +
      '<ellipse cx="32" cy="29" rx="15" ry="17" fill="' + skin + '"/>' +
      '<path d="M17 27 Q17 10 32 10 Q47 10 47 27 Q42 19 32 19 Q22 19 17 27 Z" fill="' + hair + '"/>' +
      '<circle cx="26" cy="30" r="1.8" fill="#2b2b2b"/><circle cx="38" cy="30" r="1.8" fill="#2b2b2b"/>' +
      '<path d="M27 37 Q32 40 37 37" stroke="#a85c48" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
      (emp.profession === 'developer' || emp.profession === 'researcher'
        ? '<rect x="21" y="27" width="9" height="6" rx="1.5" fill="none" stroke="#233142" stroke-width="1.5"/><rect x="34" y="27" width="9" height="6" rx="1.5" fill="none" stroke="#233142" stroke-width="1.5"/><line x1="30" y1="30" x2="34" y2="30" stroke="#233142" stroke-width="1.5"/>'
        : '') +
      '</svg>';
  }

  function currencySVG(kind) {
    if (kind === 'cash') return '<svg class="cash" viewBox="0 0 32 24"><rect x="1" y="3" width="30" height="18" rx="3" fill="#2fc456" stroke="#0d7a2e" stroke-width="2"/><rect x="4" y="6" width="24" height="12" rx="2" fill="#5be17c"/><circle cx="16" cy="12" r="4" fill="#e8ffe9" stroke="#1a9b3c" stroke-width="1.5"/><path d="M16 9v6M14 11h4" stroke="#1a9b3c" stroke-width="1.4"/></svg>';
    if (kind === 'gem') return '<svg class="gem" viewBox="0 0 28 28"><path d="M8 4h12l6 7-12 14L2 11z" fill="#36c4ff" stroke="#0b72c7" stroke-width="1.5"/><path d="M8 4l4 7-10 0zM20 4l-4 7 10 0zM12 11l4 14 4-14z" fill="#8fe8ff" opacity=".8"/></svg>';
    if (kind === 'energy') return '<svg class="energy" viewBox="0 0 24 28"><path d="M13 1L3 16h7l-2 11 13-17h-7z" fill="#ffd53d" stroke="#d48b00" stroke-width="1.5"/></svg>';
    if (kind === 'clock') return '<svg class="energy" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc83d" stroke="#a56400" stroke-width="2"/><path d="M12 6v7l5 3" stroke="#5c3400" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
    return '<span>🏆</span>';
  }

  OE.sprites = { isoToScreen, diamond, isoBox, shadow, tree, car, person, shade, drawFurnitureIso, drawBuilding, portraitSVG, currencySVG };
})(typeof globalThis !== 'undefined' ? globalThis : this);
