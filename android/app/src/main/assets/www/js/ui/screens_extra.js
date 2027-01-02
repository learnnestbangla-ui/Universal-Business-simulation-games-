/* Office Empire — Special & secondary screens from the reference designs */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, W = OE.world, P = OE.progression,
    B = OE.business, S = OE.state, UI = OE.ui, el = UI.el, btn = UI.btn;
  const SCREENS = OE.screens = OE.screens || {};
  const frame = OE.screenFrame;

  SCREENS.more = function (s) {
    const items = [
      ['🗺️', 'City Map', 'cityMap'], ['📘', 'Corporate Blueprint', 'blueprint'],
      ['🎡', 'Lucky Spin', 'spin'], ['🐷', 'Piggy Bank', 'piggy'],
      ['📋', 'Message Board', 'messageBoard'], ['💼', 'Manager Office', 'managerOffice'],
      ['⚡', 'Power Room', 'powerRoom'], ['🏛️', 'Company Overview', 'companyOverview'],
      ['👥', 'Employee Overview', 'employeeOverview'], ['📊', 'Statistics', 'statistics'],
      ['✅', 'Daily Tasks', 'dailyTasks'], ['📄', 'Available Contracts', 'contracts'],
      ['🔔', 'Notification Center', 'notifications'], ['📱', 'E-Mobile', 'emobile'],
      ['💎', 'Gems Shop', 'gems'], ['🔬', 'Research & AI', 'research'],
      ['🏆', 'Achievements', 'missions:Achievements'], ['🎁', 'Events Log', 'events']
    ];
    return frame('More — Game Features', null,
      el('div', { class: 'oe-grid c4' }, items.map(([ic, label, target]) => UI.itemCard({ icon: ic, name: label, act: 'openFeature', arg: target }))),
      { wide: true });
  };

  SCREENS.cityMap = function (s, ui) {
    const stage = el('div', { class: 'map-stage' }, el('canvas', { id: 'citymap-canvas' }));
    stage.addEventListener('pointerdown', e => {
      const rect = stage.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width, y = (e.clientY - rect.top) / rect.height;
      const d = C.DISTRICTS.find((z, i) => {
        const cx = .22 + (i % 3) * .28, cy = .25 + Math.floor(i / 3) * .36;
        return Math.hypot(x - cx, y - cy) < .15;
      });
      if (d) { OE.bus.emit('action', 'district:' + d.id); }
    });
    setTimeout(() => {
      const cv = document.getElementById('citymap-canvas');
      if (!cv) return;
      const w = cv.clientWidth || 600, h = cv.clientHeight || 300;
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#2e9f76'); g.addColorStop(1, '#186d8e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#3c4c66'; ctx.lineWidth = 12;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(0, h * i / 4); ctx.lineTo(w, h * i / 4); ctx.stroke();
      }
      C.DISTRICTS.forEach((d, i) => {
        const cx = (.22 + (i % 3) * .28) * w, cy = (.25 + Math.floor(i / 3) * .36) * h;
        const unlocked = s.world.unlocked.includes(d.id);
        ctx.fillStyle = unlocked ? '#f2f6fa' : '#2b3f66';
        ctx.strokeStyle = unlocked ? '#ffc83d' : '#7ba3d6'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(cx - 55, cy - 32, 110, 64, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = unlocked ? '#143c75' : '#b9d5ff';
        ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(d.name, cx, cy - 4);
        ctx.font = '11px sans-serif';
        ctx.fillText(unlocked ? (s.world.district === d.id ? 'CURRENT' : 'UNLOCKED') : ('🔒 Lv.' + d.unlockLevel), cx, cy + 15);
      });
    }, 0);
    return frame('City Map — Business Districts', null,
      el('div', null, [
        el('div', { class: 'oe-row between oe-card dark', style: { marginBottom: '.4em' } }, [
          el('span', { text: 'Current: ' + C.DISTRICTS.find(d => d.id === s.world.district).name + ' • Unlocked ' + s.world.unlocked.length + '/' + C.DISTRICTS.length }),
          el('span', { text: 'Tap a district to travel or unlock' })
        ]),
        stage,
        el('div', { class: 'oe-grid c3', style: { marginTop: '.4em' } }, C.DISTRICTS.map(d => {
          const unlocked = s.world.unlocked.includes(d.id);
          return el('div', { class: 'oe-card' }, [
            el('b', { text: (unlocked ? '🟢 ' : '🔒 ') + d.name }),
            el('div', { class: 'oe-sub', text: 'Lv.' + d.unlockLevel + (unlocked ? '' : ' • ' + U.fmtMoney(d.cost)) }),
            btn(unlocked ? (s.world.district === d.id ? 'Current' : 'Travel') : 'Unlock ' + U.fmtMoney(d.cost), 'district:' + d.id, unlocked ? 'sm' : 'gold sm')
          ]);
        }))
      ]), { wide: true });
  };

  SCREENS.blueprint = function (s) {
    return frame('Corporate Blueprint', null,
      el('div', { class: 'oe-col' }, [
        el('div', { class: 'oe-ribbon red flat', text: '🏁 Starter Map' }),
        ...C.DISTRICTS.map((d, i) => {
          const unlocked = s.world.unlocked.includes(d.id);
          const bldCount = s.world.buildings.filter(b => b.district === d.id && b.built).length;
          return el('div', { class: 'blueprint-card' }, [
            el('div', { class: 'thumb', text: ['🏢', '🏙️', '🌊', '⚓', '🌆', '🏛️'][i] }),
            el('div', { class: 'oe-grow' }, [
              el('div', { class: 'oe-title', text: d.name }),
              UI.progress(unlocked ? Math.min(100, 20 + bldCount * 20) : (s.player.level / d.unlockLevel * 100), unlocked ? 'green' : 'blue',
                unlocked ? bldCount + ' buildings' : 'Lv.' + d.unlockLevel),
              el('div', { class: 'oe-sub', text: d.req ? 'Requires: ' + (C.BUILDINGS.find(b => b.id === d.req) || {}).name : 'Starter district' })
            ]),
            unlocked ? el('span', { class: 'oe-pill green', text: '✓' }) : btn('Unlock', 'district:' + d.id, 'gold sm')
          ]);
        })
      ]), { narrow: true });
  };

  SCREENS.spin = function (s, ui) {
    const wheel = el('div', { class: 'spin-wheel' });
    const colors = ['#ff6b6b', '#4ecdc4', '#ffd166', '#8c7ae6', '#45b7d1', '#f7b731', '#5f27cd', '#2ecc71'];
    let svg = '<svg viewBox="0 0 200 200" width="100%" height="100%">';
    C.SPIN_REWARDS.forEach((r, i) => {
      const a0 = (i * 45 - 90) * Math.PI / 180, a1 = ((i + 1) * 45 - 90) * Math.PI / 180;
      svg += '<path d="M100 100 L' + (100 + 96 * Math.cos(a0)) + ' ' + (100 + 96 * Math.sin(a0)) +
        ' A96 96 0 0 1 ' + (100 + 96 * Math.cos(a1)) + ' ' + (100 + 96 * Math.sin(a1)) + ' Z" fill="' + colors[i] + '" stroke="#fff" stroke-width="2"/>';
      const am = (a0 + a1) / 2;
      svg += '<text x="' + (100 + 60 * Math.cos(am)) + '" y="' + (100 + 60 * Math.sin(am)) + '" fill="#fff" font-size="10" font-weight="bold" text-anchor="middle" transform="rotate(' + (i * 45) + ' ' + (100 + 60 * Math.cos(am)) + ' ' + (100 + 60 * Math.sin(am)) + ')">' + r.label + '</text>';
    });
    svg += '<circle cx="100" cy="100" r="18" fill="#ffc83d" stroke="#fff" stroke-width="4"/><text x="100" y="105" text-anchor="middle" font-size="14">⭐</text></svg>';
    wheel.innerHTML = svg;
    const cd = Math.max(0, Math.ceil((s.player.spin.freeAt - Date.now()) / 1000));
    const body = el('div', { class: 'oe-col' }, [
      el('div', { class: 'spin-wrap' }, [el('div', { class: 'spin-pointer', text: '🔻' }), wheel]),
      el('div', { class: 'oe-row', style: { justifyContent: 'center' } }, [
        btn(s.player.spin.tickets > 0 ? 'Spin (' + s.player.spin.tickets + ' ticket)' : cd ? 'Free in ' + U.fmtDuration(cd) : 'Free Spin', 'doSpin', 'gold', 'wheel'),
        btn('Buy Ticket $8,000', 'buySpinTicket', 'sm')
      ]),
      s.player.spin.lastReward ? el('div', { class: 'oe-card dark', text: 'Last reward: ' + s.player.spin.lastReward.label }) : null
    ]);
    return frame('Lucky Spin', null, body, { narrow: true });
  };

  SCREENS.piggy = function (s) {
    const pg = s.player.piggy;
    const pct = 100 * pg.gems / pg.cap;
    return frame('Piggy Bank', null, el('div', { class: 'oe-col' }, [
      el('div', { class: 'piggy-hero' }, [
        el('div', { class: 'gemtag' }, [el('span', { html: OE.sprites.currencySVG('gem') }), String(pg.gems)]),
        el('div', { class: 'pig', text: '🐷' }),
        el('div', { class: 'oe-row between' }, [el('span', { class: 'oe-pill', text: 'Level ' + pg.level }), UI.progress(pct, '', pg.gems + '/' + pg.cap)])
      ]),
      el('div', { class: 'oe-card dark' }, [
        el('div', { class: 'oe-row between' }, [el('span', { text: 'Next Level: Level ' + (pg.level + 1) }), el('span', { text: 'Storage ' + pg.cap + ' ➜ ' + (pg.cap + 50) })]),
        el('div', { class: 'oe-sub', text: 'Gems are added automatically when you make purchases in the shop.' })
      ]),
      el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-title', text: 'Extra Reward' }),
        el('div', { class: 'oe-grid c3' }, [[3, 150], [5, 300], [7, 500]].map(([lv, g]) =>
          el('div', { class: 'oe-card dark', style: { textAlign: 'center' } }, [el('div', { style: { fontSize: '1.6em' }, text: '💎' }), el('div', { text: g + ' gems' }), el('div', { class: 'oe-sub', text: 'Level ' + lv })])))
      ]),
      btn('Collect Gems', 'collectPiggy', 'gold', null)
    ]), { narrow: true });
  };

  SCREENS.messageBoard = function (s, ui) {
    const tab = argsTab(ui, 'Offices');
    const tenants = [
      { name: 'eBuy', logo: 'ebuy', room: 'Office Room 1', rent: 590, val: 212, img: '🧑‍💼' },
      { name: 'Coco-Cool', logo: 'Coco-Cool', room: 'Office Room 2', rent: 511, val: 116, img: '👩‍💼' },
      { name: 'Amazing', logo: 'Amazing', room: 'Office Room 3', rent: 511, val: 116, img: '🧑‍💻' },
      { name: 'Netflix', logo: 'M', room: 'Office Room 4', rent: 767, val: 240, img: '👨‍💻' }
    ];
    const list = tab === 'Offices' ? tenants : [
      { name: 'Cafeteria', logo: '☕', room: 'Common Area', rent: 320, val: 90, img: '☕' },
      { name: 'Gym & Wellness', logo: '🏋️', room: 'Common Area', rent: 280, val: 80, img: '🏋️' }
    ];
    const body = el('div', null, list.map(t => el('div', { class: 'tenant-card', style: { marginBottom: '.5em' } }, [
      el('div', { class: 'tenant-head' }, [t.name, el('span', { class: 'oe-pill purple', style: { float: 'right' }, text: 'B' })]),
      el('div', { class: 'tenant-body' }, [
        el('div', { class: 'tenant-logo', text: t.logo }),
        el('div', { class: 'tenant-info' }, [
          el('div', { class: 'oe-row' }, [el('span', { style: { fontSize: '1.7em' }, text: t.img }),
            el('div', null, [el('b', { text: 'Rent: ' + U.fmtMoney(t.rent) + '/10s (-20%)' }), el('div', { text: 'Valuation: ' + U.fmtMoney(t.val) + '/s (-48%)' })])]),
          el('div', { class: 'oe-sub', text: 'Facility Requirement' }),
          el('div', { class: 'oe-grid c5' }, [
            ['🖥️ Desk', '1/1', true], ['🪑 Chair', '0/8', false], ['🪴 Plant', '0/2', false],
            ['🖨️ Printer', '0/1', false], ['☕ Coffee', '0/1', false]
          ].map(([lbl, cnt, ok]) => el('div', { class: 'req-tile' + (ok ? ' ok' : '') }, [el('div', { text: lbl }), el('div', { text: cnt })])))
        ])
      ])
    ])));
    return frame('Message Board', UI.tabs([{ id: 'Offices', label: 'Offices' }, { id: 'Common Areas', label: 'Common Areas' }], tab, 'messageTab'), body, { wide: true });
  };
  function argsTab(ui, def) { return ui.messageTab || def; }

  SCREENS.managerOffice = function (s) {
    const lv = s.player.managerOfficeLevel;
    return frame('Manager Office', null, el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card dark', style: { textAlign: 'center' } }, [
        el('div', { style: { fontSize: '3em' }, text: '🪑' }), el('div', { class: 'oe-title', text: 'Manager Office  Lv.' + lv }),
        el('div', { class: 'oe-sub', text: 'Income Bonus: +' + (lv * 25) + '%' }),
        el('div', { class: 'oe-sub', text: 'Upgrade cost: ' + U.fmtMoney(50000 * lv) }),
        btn('Upgrade Office', 'upgradeManagerOffice', 'green')
      ])
    ]), { narrow: true });
  };
  SCREENS.powerRoom = function (s) {
    const lv = s.player.powerLevel;
    return frame('Power Room', null, el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card dark', style: { textAlign: 'center' } }, [
        el('div', { style: { fontSize: '3em' }, text: '⚡' }), el('div', { class: 'oe-title', text: 'Power Generator  Lv.' + lv }),
        el('div', { class: 'oe-sub', text: 'Power Output: +' + (lv * 40) + '% • Energy ' + s.player.energy + '/' + s.player.maxEnergy }),
        el('div', { class: 'oe-sub', text: 'Upgrade cost: ' + U.fmtMoney(30000 * lv) }),
        btn('Upgrade Generator', 'upgradePower', 'green')
      ])
    ]), { narrow: true });
  };

  SCREENS.companyOverview = function (s) {
    const co = B.activeCompany(s);
    return frame('Company Overview', null, el('div', { class: 'oe-grid c2' }, [
      el('div', { class: 'oe-card dark' }, [
        el('div', { class: 'oe-title', text: co.icon + ' ' + co.name }),
        el('div', { class: 'oe-sub', text: co.typeName + ' • Lv.' + co.level }),
        UI.progress(co.reputation, 'gold', 'Reputation ' + Math.round(co.reputation)),
        el('div', { class: 'oe-sub', text: 'Client Satisfaction: ' + Math.round(co.satisfaction) + '%' }),
        btn('Manage Companies', 'openScreen:business', 'sm')
      ]),
      el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-title', text: 'Financial Summary' }),
        OE.screenHelpers.moneyLine('Revenue', co.revenue, 'oe-money'),
        OE.screenHelpers.moneyLine('Expenses', co.expenses),
        OE.screenHelpers.moneyLine('Net Profit', co.profit, 'oe-money'),
        el('div', { class: 'oe-sub', text: 'Buildings: ' + s.world.buildings.filter(b => b.built).length + ' • Rooms: ' + s.rooms.length + ' • Staff: ' + s.employees.length })
      ])
    ]), { wide: true });
  };
  SCREENS.employeeOverview = function (s) {
    return frame('Employee Overview', null, el('div', { class: 'oe-grid c3' },
      s.employees.filter(e => e.status === 'active').map(e => OE.screenHelpers.empTile(e))), { wide: true });
  };
  SCREENS.statistics = function (s) {
    const cv = el('div', { class: 'chart-wrap' }, el('canvas', { id: 'stats-chart' }));
    setTimeout(() => OE.iso.drawChart(document.getElementById('stats-chart'), s.economy.chart), 0);
    return frame('Statistics', null, el('div', null, [
      cv,
      el('div', { class: 'oe-grid c4', style: { marginTop: '.5em' } }, [
        OE.screenHelpers.statTile('Total Income', s.economy.totalIncome),
        OE.screenHelpers.statTile('Total Profit', s.player.totalEarned - s.player.totalSpent),
        OE.screenHelpers.statTile('Net Worth', E.computeRates(s).netWorth),
        OE.screenHelpers.statTile('Projects Done', s.stats.projectsCompleted)
      ])
    ]), { wide: true });
  };
  SCREENS.dailyTasks = function (s) {
    return frame('Daily Tasks', null, el('div', null, [
      el('div', { class: 'oe-card dark' }, [
        el('b', { text: 'Daily Checklist — Resets in ' + U.fmtDuration((s.missions.resetAt - Date.now()) / 1000) }),
        UI.progress(s.stats.shopPurchases % 3 / 3 * 100, 'green', 'Shop visits ' + (s.stats.shopPurchases % 3) + '/3')
      ]),
      el('div', { class: 'oe-grid c3', style: { marginTop: '.5em' } }, C.MISSIONS.filter(m => m.cat === 'Daily').map(m => {
        const cur = P.missionProgress(s, m), done = cur >= m.target;
        return el('div', { class: 'oe-card' }, [
          el('b', { text: m.title }), UI.progress(100 * cur / m.target, done ? 'green' : '', cur + '/' + m.target),
          done ? btn('Claim Reward', 'claimMission', 'green sm', m.id) : btn('Go', 'missionGoto', 'sm', 'Daily')
        ]);
      }))
    ]), { wide: true });
  };
  SCREENS.contracts = function (s) { return SCREENS.business(s, {}, { tab: 'contracts' }); };
  SCREENS.notifications = function (s) {
    return frame('Notification Center', null,
      s.notifications.length ? s.notifications.map(n => el('div', { class: 'log-card' + (n.read ? '' : ' unread'), 'data-act': 'readNotification', 'data-arg': n.id }, [
        el('div', { class: 't', text: (n.kind === 'danger' ? '⚠️ ' : n.kind === 'success' ? '✅ ' : '🔔 ') + n.title }),
        el('div', { class: 'b', text: n.body })
      ])) : el('div', { class: 'oe-empty', text: 'No notifications.' }), { narrow: true });
  };
  SCREENS.events = function (s) {
    return frame('Event Log', null,
      s.events.log.length ? s.events.log.map(l => el('div', { class: 'log-card' }, [
        el('div', { class: 't', text: l.title }), el('div', { class: 'b', text: l.message })
      ])) : el('div', { class: 'oe-empty', text: 'No events have occurred yet.' }), { narrow: true });
  };
  SCREENS.emobile = function (s) {
    const apps = [
      ['💬', 'Message', 'openScreen:notifications', '#2fc456'],
      ['📁', 'Company', 'openScreen:business', '#f5a623'],
      ['🏦', 'Bank', 'openScreen:finance', '#2f82f0']
    ];
    return frame('E-Mobile', null, el('div', { class: 'phone-shell' }, [
      el('div', { class: 'phone-screen' }, [
        el('div', { class: 'phone-status' }, [el('span', { text: 'E-Mobile' }), el('span', { text: '📶 🔋' })]),
        el('div', { class: 'phone-clock', text: new Date().toTimeString().slice(0, 5) }),
        el('div', { class: 'phone-apps' }, apps.map(([ic, nm, act, col]) =>
          el('div', { class: 'phone-app', 'data-act': act }, [el('div', { class: 'ic', style: { background: col }, text: ic }), el('span', { text: nm })]))),
        el('div', { class: 'phone-nav' }, [el('span', { 'data-act': 'closeScreen', text: '🏠' }), el('span', { 'data-act': 'openPopup:pause', text: '⏻' }), el('span', { 'data-act': 'closeScreen', text: '↩' })])
      ])
    ]), { narrow: true });
  };
  SCREENS.gems = function (s) { return SCREENS.shop(s, {}, { tab: 'gems' }); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
