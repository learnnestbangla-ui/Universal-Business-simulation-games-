/* Office Empire — Reusable DOM component library */
(function (OE) {
  'use strict';
  const U = OE.util, SP = OE.sprites;
  const C = OE.config;

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(ch => {
        if (ch === null || ch === undefined || ch === false) return;
        node.appendChild(typeof ch === 'object' && ch.nodeType ? ch : document.createTextNode(String(ch)));
      });
    }
    return node;
  }
  function frag(list) { const f = document.createDocumentFragment(); (list || []).forEach(x => x && f.appendChild(x)); return f; }
  function btn(label, act, cls, arg) {
    return el('button', { class: 'oe-btn ' + (cls || ''), 'data-act': act, 'data-arg': arg !== undefined ? String(arg) : '' }, label);
  }
  function iconBtn(icon, act, arg, cls) {
    return el('button', { class: 'oe-icon-btn ' + (cls || ''), 'data-act': act, 'data-arg': arg !== undefined ? String(arg) : '' }, icon);
  }
  function closeBtn(act, arg) {
    return el('button', { class: 'oe-btn oe-close popup-close', 'data-act': act || 'closePopup', 'data-arg': arg !== undefined ? String(arg) : '' }, '✕');
  }
  function progress(pct, cls, label) {
    const p = U.clamp(Math.round(pct || 0), 0, 100);
    return el('div', { class: 'oe-progress ' + (cls || '') },
      [el('i', { style: { width: p + '%' } }), label !== undefined ? el('span', { class: 'lbl', text: label }) : null]);
  }
  function currency(kind, amount, plusAct) {
    return el('span', { class: 'oe-currency' },
      [el('span', { html: SP.currencySVG(kind) }), String(amount !== undefined ? U.fmtMoney(amount) : ''),
       plusAct ? el('button', { class: 'plus', 'data-act': plusAct }, '+') : null]);
  }
  function portrait(emp, cls) {
    return el('div', { class: 'oe-avatar ' + (cls || ''), html: SP.portraitSVG(emp) });
  }
  function stars(n) { return el('span', { class: 'oe-stars', text: '★'.repeat(U.clamp(n || 1, 0, 5)) }); }
  function tabs(items, active, act) {
    return el('div', { class: 'oe-tabs' }, items.map(t =>
      el('button', { class: 'oe-tab' + (t.id === active ? ' active' : ''), 'data-act': act, 'data-arg': t.id }, t.label)));
  }
  function panel(title, body, opts) {
    opts = opts || {};
    const p = el('div', { class: 'oe-panel ' + (opts.cls || '') + (opts.pop ? ' pop' : '') });
    if (title !== null) {
      const ribbon = el('div', { class: 'oe-ribbon ' + (opts.ribbon || '') }, title);
      if (opts.closeAct !== false) ribbon.appendChild(closeBtn(opts.closeAct || 'closeScreen', opts.closeArg));
      p.appendChild(ribbon);
    }
    if (opts.preBody) p.appendChild(opts.preBody);
    if (body) {
      const b = el('div', { class: 'oe-body' }, body);
      if (opts.bodyStyle) Object.assign(b.style, opts.bodyStyle);
      p.appendChild(b);
    }
    if (opts.footer) p.appendChild(opts.footer);
    return p;
  }
  function rewardChips(reward) {
    const out = [];
    if (reward.money) out.push(el('span', { class: 'reward-chip' }, [el('span', { html: SP.currencySVG('cash') }), U.fmtMoney(reward.money)]));
    if (reward.gems) out.push(el('span', { class: 'reward-chip' }, [el('span', { html: SP.currencySVG('gem') }), reward.gems]));
    if (reward.xp) out.push(el('span', { class: 'reward-chip', text: '⭐ +' + reward.xp + ' XP' }));
    if (reward.energy) out.push(el('span', { class: 'reward-chip', text: '⚡ +' + reward.energy }));
    return el('div', { class: 'reward-chips' }, out);
  }
  function itemCard(o) {
    return el('div', {
      class: 'item-card' + (o.selected ? ' selected' : '') + (o.locked ? ' locked' : ''),
      'data-act': o.act, 'data-arg': o.arg
    }, [
      o.badge ? el('span', { class: 'badge', text: o.badge }) : null,
      el('div', { class: 'art', text: o.icon || '📦' }),
      el('div', { class: 'nm', text: o.name }),
      o.sub ? el('div', { class: 'sub', text: o.sub }) : null,
      o.price !== undefined ? el('div', { class: 'price', text: o.price }) : null,
      o.btn ? btn(o.btn, o.act, o.btnCls || 'sm', o.arg) : null
    ]);
  }
  function settingRow(label, control) {
    return el('div', { class: 'setting-row' }, [el('span', { text: label }), control]);
  }
  function toggle(on, act, arg) {
    return el('div', { class: 'toggle' + (on ? ' on' : ''), 'data-act': act, 'data-arg': arg || '' });
  }
  function toast(text, kind) {
    const layer = document.getElementById('toast-layer');
    if (!layer) return;
    const t = el('div', { class: 'toast ' + (kind || '') }, text);
    layer.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, 2400);
  }

  OE.ui = Object.assign(OE.ui || {}, { el, frag, btn, iconBtn, closeBtn, progress, currency, portrait, stars, tabs, panel, rewardChips, itemCard, settingRow, toggle, toast });
})(typeof globalThis !== 'undefined' ? globalThis : this);
