/* Office Empire — Primary gameplay screens (all wired to live state) */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, W = OE.world, EMP = OE.employees,
    B = OE.business, P = OE.progression, S = OE.state, UI = OE.ui, el = UI.el, btn = UI.btn;

  const SCREENS = OE.screens = OE.screens || {};
  function frame(title, tabs, body, opts) {
    opts = opts || {};
    return el('div', { class: 'screen-backdrop' },
      UI.panel(title, body, Object.assign({
        cls: 'screen-panel ' + (opts.wide ? 'wide ' : '') + (opts.narrow ? 'narrow ' : '') + (opts.tall ? 'tall ' : ''),
        closeAct: 'closeScreen', preBody: tabs || null, pop: true
      }, opts)));
  }
  function moneyLine(label, val, color) {
    return el('div', { class: 'oe-row between' }, [el('span', { text: label }), el('b', { class: color || '', text: U.fmtMoney(val) })]);
  }
  function statPill(icon, text) { return el('span', { class: 'oe-pill' }, icon + ' ' + text); }

  /* ---------- 1. BUILD ---------- */
  SCREENS.build = function (s, ui, args) {
    const tab = args.tab || 'buildings';
    const tabs = UI.tabs([{ id: 'buildings', label: '🏢 Buildings' }, { id: 'construction', label: '🚧 Construction' }, { id: 'upgrade', label: '⬆️ Upgrade' }], tab, 'screenTab:build');
    let body;
    if (tab === 'construction') {
      const list = s.world.buildings.filter(b => !b.built);
      body = list.length ? list.map(b => {
        const pct = U.clamp(100 * (1 - (b.constructionEnds - s.clock.elapsed) / Math.max(1, b.constructionEnds - b.constructionStart)), 0, 100);
        return UI.el('div', { class: 'oe-card dark' }, [
          el('div', { class: 'oe-row between' }, [el('b', { text: '🚧 ' + b.name }), UI.progress(pct, '', Math.round(pct) + '%')]),
          el('div', { class: 'oe-sub', text: 'Time remaining: ' + U.fmtDuration(b.constructionEnds - s.clock.elapsed) }),
          el('div', { class: 'oe-row', style: { marginTop: '.4em' } }, [
            btn('Finish Now (20 💎)', 'finishConstruction', 'gold sm', b.id),
            btn('Details', 'buildingInfo', 'sm', b.id)
          ])
        ]);
      }) : el('div', { class: 'oe-empty', text: 'No construction in progress. Choose a building to start!' });
    } else if (tab === 'upgrade') {
      body = el('div', { class: 'oe-grid c3' }, s.world.buildings.filter(b => b.built).map(b => {
        const def = C.BUILDINGS.find(x => x.id === b.type);
        const cost = W.buildingUpgradeCost(s, b);
        return el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-title', text: '🏢 ' + b.name }),
          el('div', { class: 'oe-sub', text: 'Lv.' + b.level + '/' + def.maxFloors + ' • ' + b.rooms.length + ' rooms • Condition ' + Math.round(b.condition) + '%' }),
          el('div', { class: 'oe-row wrap', style: { marginTop: '.4em' } }, [
            btn('Upgrade ' + U.fmtMoney(cost), 'upgradeBuilding', 'green sm', b.id),
            btn('Renovate', 'renovateBuilding', 'sm', b.id),
            btn('Relocate', 'startRelocate', 'sm', b.id),
            btn('Info', 'buildingInfo', 'sm', b.id)
          ])
        ]);
      }));
    } else {
      const cats = ['All', ...new Set(C.BUILDINGS.map(b => b.cat))];
      const cat = args.cat || 'All';
      const catTabs = UI.tabs(cats.map(c => ({ id: c, label: c })), cat, 'buildCat');
      const defs = C.BUILDINGS.filter(b => cat === 'All' || b.cat === cat);
      body = el('div', null, [
        catTabs,
        el('div', { class: 'oe-grid c4' }, defs.map(d => {
          const builtBefore = s.world.buildings.some(b => b.type === d.id);
          const locked = !!(d.req && !s.world.buildings.some(b => b.type === d.req && b.built));
          return UI.itemCard({
            icon: d.cat === 'Office' ? '🏢' : d.cat === 'Corporate' ? '🏙️' : d.cat === 'Commercial' ? '🏬' : '⚡',
            name: d.name, sub: d.rooms + ' rooms • upkeep ' + U.fmtMoney(d.upkeep),
            price: U.fmtMoney(d.cost), locked,
            badge: locked ? '🔒' : builtBefore ? '✓' : null,
            act: 'pickBuilding', arg: d.id,
            btn: locked ? 'Locked' : 'Build'
          });
        }))
      ]);
    }
    return frame('Build — Buildings', tabs, body);
  };

  /* ---------- 2. ROOMS ---------- */
  SCREENS.rooms = function (s, ui, args) {
    const tab = args.tab || 'list';
    const tabs = UI.tabs([
      { id: 'list', label: '🗂️ My Rooms' }, { id: 'add', label: '➕ New Room' },
      { id: 'interior', label: '🛋️ Interior' }, { id: 'furniture', label: '🛒 Furniture' },
      { id: 'inventory', label: '📦 Inventory' }
    ], tab, 'screenTab:rooms');
    let body;
    if (tab === 'add') {
      const cat = args.cat || 'All';
      const cats = ['All', ...new Set(C.ROOM_TYPES.map(r => r.cat))];
      body = el('div', null, [
        UI.tabs(cats.map(c => ({ id: c, label: c })), cat, 'roomCat'),
        el('div', { class: 'oe-grid c4' }, C.ROOM_TYPES.filter(r => cat === 'All' || r.cat === cat).map(r => {
          const locked = !!(r.req && !s.rooms.some(x => x.type === r.req));
          return UI.itemCard({
            icon: r.icon, name: r.name, sub: 'Cap ' + r.cap + ' • ' + r.benefit,
            price: U.fmtMoney(r.cost), locked, badge: locked ? '🔒' : null,
            act: locked ? null : 'addRoom', arg: r.id, btn: locked ? 'Locked' : 'Build'
          });
        }))
      ]);
    } else if (tab === 'interior') {
      const room = s.rooms.find(r => r.id === (args.roomId || ui.selectedRoom)) || s.rooms[0];
      if (!room) return frame('Rooms', tabs, el('div', { class: 'oe-empty', text: 'No rooms yet.' }));
      ui.selectedRoom = room.id;
      const reqs = W.facilityRequirements(s, room);
      const usedInv = Object.keys(s.inventory).filter(k => s.inventory[k] > 0);
      const stage = el('div', { class: 'room-stage' }, el('canvas', { id: 'room-canvas' }));
      stage.addEventListener('pointerdown', e => {
        const rect = stage.getBoundingClientRect();
        const px = e.clientX - rect.left, py = e.clientY - rect.top;
        const tw = Math.min(rect.width / 11, rect.height / 6.5), th = tw * .5;
        const ox = rect.width * .5, oy = rect.height * .2;
        const dx = (px - ox) / (tw / 2), dy = (py - oy) / (th / 2);
        const tx = Math.floor((dx + dy) / 2), ty = Math.floor((dy - dx) / 2);
        if (ui.roomPlace && ui.roomPlace.item) {
          const r = W.placeFurniture(s, room.id, ui.roomPlace.item, tx, ty, ui.roomPlace.rot || 0);
          if (r.ok) { toast('Placed furniture!', 'good'); OE.bus.emit('uiRefresh'); }
          else toast(r.reason, 'bad');
        } else if (ui.moveFurniture) {
          const r = W.moveFurniture(s, room.id, ui.moveFurniture, tx, ty);
          if (r.ok) { ui.moveFurniture = null; OE.bus.emit('uiRefresh'); }
          else toast(r.reason, 'bad');
        }
      });
      const side = el('div', { class: 'room-side' }, [
        el('div', { class: 'oe-card dark' }, [
          el('div', { class: 'oe-title', text: room.name }),
          el('div', { class: 'oe-sub', text: 'Lv.' + room.level + ' • Mood ' + Math.round(room.mood) + '% • ' + room.employees.length + ' staff' }),
          el('div', { class: 'oe-row between', style: { marginTop: '.3em' } }, [el('span', { text: 'Valuation' }), el('b', { class: 'oe-money', text: U.fmtMoney(room.valuation) })]),
          el('div', { class: 'oe-row between' }, [el('span', { text: 'Revenue/10s' }), el('b', { class: 'oe-money', text: U.fmtMoney(E.roomRevenue(s, room) * 10) })]),
          el('div', { class: 'oe-row', style: { marginTop: '.4em' } }, [
            btn('Upgrade', 'upgradeRoom', 'green xs', room.id),
            btn('Staff', 'assignStaff', 'xs', room.id),
            btn('Rotate ↻', 'rotatePlace', 'xs')
          ])
        ]),
        el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-title', text: 'Facility Requirement' }),
          ...reqs.map(r => el('div', { class: 'oe-row between', style: { fontSize: '.8em' } }, [
            el('span', { text: r.label }),
            el('b', { style: { color: r.have >= r.need ? '#159a36' : '#d13a3a' }, text: r.have + '/' + r.need })
          ]))
        ]),
        el('div', { class: 'oe-card', html: '<div class="oe-title">Employee Mood</div>' },
          room.employees.map(eid => {
            const e = s.employees.find(z => z.id === eid);
            if (!e) return null;
            const mood = e.happiness >= 65 ? '😊' : e.happiness >= 40 ? '😐' : '😠';
            return el('div', { class: 'oe-row', style: { gap: '.3em', marginTop: '.25em' } }, [
              UI.portrait(e), el('span', { class: 'oe-sub grow', text: e.name.split(' ')[0] + ' ' + mood })
            ]);
          })),
        el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-title', text: 'Place from Inventory' }),
          el('div', { class: 'oe-row wrap' }, usedInv.map(k => {
            const fd = C.FURNITURE.find(f => f.id === k);
            const active = ui.roomPlace && ui.roomPlace.item === k;
            return btn(fd.icon + ' ' + fd.name.split(' ')[0] + ' (' + s.inventory[k] + ')', 'selectPlaceItem', active ? 'green xs' : 'xs', k);
          })),
          ui.roomPlace ? el('div', { class: 'oe-row', style: { marginTop: '.3em' } }, [btn('Cancel Placement', 'cancelPlace', 'red xs')]) : null
        ])
      ]);
      body = el('div', { class: 'room-main' }, [stage, side]);
    } else if (tab === 'furniture') {
      const cat = args.cat || 'All';
      const cats = ['All', ...new Set(C.FURNITURE.map(f => f.cat))];
      body = el('div', null, [
        UI.tabs(cats.map(c => ({ id: c, label: c })), cat, 'furnitureCat'),
        el('div', { class: 'oe-grid c5' }, C.FURNITURE.filter(f => cat === 'All' || f.cat === cat).map(f => UI.itemCard({
          icon: f.icon, name: f.name, sub: '+$' + f.income + '/cycle • Mood +' + f.mood,
          price: U.fmtMoney(f.cost), locked: s.player.level < f.reqLevel,
          badge: s.player.level < f.reqLevel ? 'Lv.' + f.reqLevel : null,
          act: 'buyFurniture', arg: f.id, btn: 'Buy'
        })))
      ]);
    } else if (tab === 'inventory') {
      const keys = Object.keys(s.inventory).filter(k => s.inventory[k] > 0);
      body = keys.length ? el('div', { class: 'oe-grid c4' }, keys.map(k => {
        const f = C.FURNITURE.find(z => z.id === k);
        return UI.itemCard({ icon: f.icon, name: f.name, price: 'x' + s.inventory[k], act: 'inventoryToRoom', arg: k, btn: 'Place in Room' });
      })) : el('div', { class: 'oe-empty', text: 'Inventory empty — buy furniture in the Shop.' });
    } else {
      body = el('div', { class: 'oe-grid c3' }, s.rooms.map(r => el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-row between' }, [
          el('b', { text: (C.ROOM_TYPES.find(t => t.id === r.type) || {}).icon + ' ' + r.name }),
          el('span', { class: 'oe-pill', text: 'Lv.' + r.level })
        ]),
        el('div', { class: 'oe-sub', text: (C.ROOM_TYPES.find(t => t.id === r.type) || {}).benefit }),
        el('div', { class: 'oe-row between', style: { marginTop: '.3em', fontSize: '.82em' } }, [
          el('span', { text: 'Mood ' + Math.round(r.mood) + '% • ' + r.employees.length + ' staff' }),
          el('b', { class: 'oe-money', text: U.fmtMoney(E.roomRevenue(s, r) * 10) + '/10s' })
        ]),
        UI.progress(r.mood, 'green'),
        el('div', { class: 'oe-row', style: { marginTop: '.4em' } }, [
          btn('Enter Room', 'openRoom', 'sm', r.id),
          btn('Upgrade', 'upgradeRoom', 'green sm', r.id)
        ])
      ])));
    }
    const p = frame('Rooms — Management', tabs, body, { wide: true });
    if (tab === 'interior') setTimeout(() => OE.iso.drawRoom(document.getElementById('room-canvas'), s, ui.selectedRoom, ui), 0);
    return p;
  };

  /* ---------- 3. EMPLOYEES ---------- */
  SCREENS.employees = function (s, ui, args) {
    const tab = args.tab || 'main';
    const tabs = UI.tabs([
      { id: 'main', label: '👥 All Staff' }, { id: 'departments', label: '🏬 Departments' },
      { id: 'hire', label: '➕ Hire' }, { id: 'training', label: '🎓 Training' },
      { id: 'performance', label: '📊 Performance' }, { id: 'profile', label: '👤 Profile' }
    ], tab, 'screenTab:employees');
    let body;
    if (tab === 'hire') {
      const cands = EMP.candidates(s);
      body = el('div', null, [
        el('div', { class: 'oe-row between oe-card dark', style: { marginBottom: '.5em' } }, [
          el('span', { text: 'Employees: ' + s.employees.filter(e => e.status === 'active').length + '/' + EMP.maxEmployees(s) }),
          btn('Refresh Candidates ($500)', 'refreshCandidates', 'sm')
        ]),
        el('div', { class: 'oe-grid c3' }, cands.map(c => el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-row' }, [UI.portrait(c), el('div', { class: 'oe-grow' }, [
            el('div', { class: 'oe-title', text: c.name }),
            el('div', { class: 'oe-sub', text: c.professionName + ' • Age ' + c.age + ' • Exp ' + c.experience + 'y' }),
            el('div', { class: 'oe-sub', text: 'Prod ' + Math.round(c.productivity) + '% • ' + C.DEPARTMENTS.find(d => d.id === c.dept).name }),
            el('div', { class: 'oe-sub', text: 'Salary ' + U.fmtMoney(c.salary) + '/day' })
          ])]),
          UI.progress(c.productivity, 'green', 'Skill ' + Math.round((c.skills.Programming + c.skills.Design + c.skills.Management) / 3) + '%'),
          el('div', { class: 'oe-row', style: { marginTop: '.4em' } }, [btn('Hire ' + U.fmtMoney(EMP.hireCost(c)), 'hireEmployee', 'green sm', c.id)])
        ])))
      ]);
    } else if (tab === 'departments') {
      const dept = args.dept || 'developers';
      const members = s.employees.filter(e => e.status === 'active' && e.dept === dept);
      body = el('div', null, [
        UI.tabs(C.DEPARTMENTS.map(d => ({ id: d.id, label: d.icon + ' ' + d.name })), dept, 'employeeDept'),
        el('div', { class: 'oe-grid c3', style: { marginTop: '.4em' } }, members.map(e => empTile(e)))
      ]);
    } else if (tab === 'training') {
      const active = s.trainings;
      const emp = s.employees.find(e => e.id === (args.empId || ui.selectedEmployee)) || s.employees.find(e => e.status === 'active');
      body = el('div', null, [
        el('div', { class: 'oe-card dark' }, [
          el('div', { class: 'oe-title', text: '🎓 Training Programs' }),
          el('div', { class: 'oe-sub', text: 'Select an employee, then enroll them in a course to permanently improve skills.' }),
          el('div', { class: 'oe-row wrap', style: { marginTop: '.4em' } }, s.employees.filter(e => e.status === 'active').map(e =>
            btn(e.name.split(' ')[0], 'selectTrainEmp', emp && emp.id === e.id ? 'green xs' : 'xs', e.id)))
        ]),
        active.length ? el('div', { class: 'oe-card', style: { marginTop: '.5em' } }, active.map(t => {
          const e = s.employees.find(z => z.id === t.employeeId), c = C.TRAININGS.find(z => z.id === t.courseId);
          const pct = U.clamp(100 * (1 - (t.ends - s.clock.elapsed) / Math.max(1, t.duration)), 0, 100);
          return el('div', null, [
            el('div', { class: 'oe-row between' }, [el('b', { text: e.name + ' — ' + c.name }), el('span', { text: U.fmtDuration(t.ends - s.clock.elapsed) })]),
            UI.progress(pct, 'blue', Math.round(pct) + '%')
          ]);
        })) : null,
        el('div', { class: 'oe-grid c3', style: { marginTop: '.5em' } }, C.TRAININGS.map(c => UI.itemCard({
          icon: c.icon, name: c.name, sub: c.skill + ' +' + c.gain + ' • ' + c.hours + 'h',
          price: U.fmtMoney(c.cost), act: 'startTraining', arg: c.id + '|' + (emp ? emp.id : ''), btn: 'Start Training'
        })))
      ]);
    } else if (tab === 'performance') {
      body = el('div', { class: 'oe-grid c3' }, s.employees.filter(e => e.status === 'active').map(e => el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-row' }, [UI.portrait(e), el('div', null, [el('b', { text: e.name }), el('div', { class: 'oe-sub', text: e.professionName }), UI.stars(e.stars)])]),
        ...C.SKILLS.slice(0, 4).map(sk => el('div', { class: 'skill-line' }, [el('span', { style: { width: '6em' }, text: sk }), UI.progress(e.skills[sk] || 0, 'blue')])),
        el('div', { class: 'oe-sub', text: 'Productivity ' + Math.round(e.productivity) + '% • Happiness ' + Math.round(e.happiness) + '% • Energy ' + Math.round(e.energy) + '%' })
      ])));
    } else if (tab === 'profile') {
      const e = s.employees.find(z => z.id === (args.empId || ui.selectedEmployee)) || s.employees.find(z => z.status === 'active');
      if (!e) return frame('Employees', tabs, el('div', { class: 'oe-empty', text: 'No employees yet.' }));
      ui.selectedEmployee = e.id;
      body = el('div', { class: 'oe-grid c2' }, [
        el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-row' }, [UI.portrait(e), el('div', null, [
            el('div', { class: 'oe-title', text: e.name }), el('div', { class: 'oe-sub', text: e.professionName + ' • ' + C.DEPARTMENTS.find(d => d.id === e.dept).name }),
            UI.stars(e.stars), el('div', { class: 'oe-sub', text: 'Status: ' + (s.trainings.some(t => t.employeeId === e.id) ? '🎓 Training' : e.fsm) })
          ])]),
          el('div', { class: 'oe-sep' }),
          el('div', { class: 'oe-sub', text: 'Age ' + e.age + ' • Experience ' + e.experience + 'y • Salary ' + U.fmtMoney(e.salary) }),
          el('div', { class: 'oe-sub', text: 'Productivity ' + Math.round(e.productivity) + '% • Happiness ' + Math.round(e.happiness) + '% • Energy ' + Math.round(e.energy) + '% • Health ' + Math.round(e.health) + '%' }),
          el('div', { class: 'oe-sub', text: 'Loyalty ' + Math.round(e.loyalty) + '% • Workload ' + Math.round(e.workload) + '%' }),
          el('div', { class: 'oe-row wrap', style: { marginTop: '.5em' } }, [
            btn('Promote', 'promoteEmployee', 'green sm', e.id),
            btn('Bonus', 'bonusEmployee', 'gold sm', e.id),
            btn('Train', 'trainEmployee', 'sm', e.id),
            btn('Fire', 'fireEmployee', 'red sm', e.id)
          ]),
          el('div', { class: 'oe-row', style: { marginTop: '.4em' } }, [
            el('span', { class: 'oe-sub', text: 'Dept:' }),
            el('select', { class: 'oe-btn sm', 'data-act': 'doChangeDept', style: { background: '#fff', color: '#143c75' } },
              C.DEPARTMENTS.map(d => el('option', { value: d.id, selected: d.id === e.dept }, d.name)))
          ])
        ]),
        el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-title', text: 'Skills & History' }),
          ...C.SKILLS.map(sk => el('div', { class: 'skill-line' }, [el('span', { style: { width: '7em' }, text: sk }), UI.progress(e.skills[sk] || 0, 'green', (e.skills[sk] || 0) + '%')])),
          el('div', { class: 'oe-sep' }),
          el('div', { class: 'oe-title', text: 'Recent Activity' }),
          (e.history.length ? e.history.slice(0, 5) : [{ text: 'Working at ' + ((s.rooms.find(r => r.id === e.roomId) || {}).name || 'Office') }]).map(h =>
            el('div', { class: 'oe-sub', text: '• ' + h.text }))
        ])
      ]);
    } else {
      const dept = args.dept || 'all';
      const list = s.employees.filter(e => e.status === 'active' && (dept === 'all' || e.dept === dept));
      body = el('div', null, [
        el('div', { class: 'oe-row between oe-card dark' }, [
          el('span', { text: 'Total Staff: ' + s.employees.filter(e => e.status === 'active').length + ' / ' + EMP.maxEmployees(s) + ' • Avg Productivity: ' + Math.round(EMP.overallProductivity(s)) + '%' }),
          btn('Hire Employee', 'openScreen:employees:hire', 'gold sm')
        ]),
        el('div', { class: 'oe-grid c3', style: { marginTop: '.5em' } }, list.map(empTile))
      ]);
    }
    return frame('Employees — Management', tabs, body, { wide: true });
  };
  function empTile(e) {
    return el('div', { class: 'emp-row', 'data-act': 'employeeProfile', 'data-arg': e.id }, [
      UI.portrait(e),
      el('div', { class: 'oe-grow' }, [
        el('div', { class: 'nm', text: e.name }),
        el('div', { class: 'sub', text: e.professionName + ' • ' + UI.stars(e.stars).textContent }),
        el('div', { class: 'sub', text: 'Prod ' + Math.round(e.productivity) + '% • ' + (e.fsm === 'walking' ? '🚶' : e.fsm === 'typing' ? '⌨️' : e.fsm === 'meeting' ? '🗣️' : e.fsm === 'training' ? '🎓' : '💼') + ' ' + e.fsm }),
        UI.progress(e.happiness, 'green')
      ]),
      btn('Profile', 'employeeProfile', 'xs', e.id)
    ]);
  }

  /* ---------- 4. BUSINESS ---------- */
  SCREENS.business = function (s, ui, args) {
    const tab = args.tab || 'companies';
    const tabs = UI.tabs([
      { id: 'companies', label: '🏛️ Companies' }, { id: 'projects', label: '📁 Projects' },
      { id: 'contracts', label: '📄 Contracts' }, { id: 'departments', label: '🏢 Departments' },
      { id: 'reputation', label: '⭐ Reputation' }
    ], tab, 'screenTab:business');
    let body;
    if (tab === 'projects') {
      const active = s.projects.filter(p => p.status === 'active');
      body = el('div', null, [
        el('div', { class: 'oe-title', text: 'Active Projects (' + active.length + '/4)' }),
        active.length ? active.map(p => el('div', { class: 'oe-card', style: { marginTop: '.4em' } }, [
          el('div', { class: 'oe-row between' }, [
            el('b', { text: p.icon + ' ' + p.name + ' — ' + p.client }),
            el('span', { class: 'oe-money', text: U.fmtMoney(p.reward) })
          ]),
          UI.progress(100 * p.progress / p.work, 'blue', Math.round(p.progress) + '/' + p.work),
          el('div', { class: 'oe-row between', style: { marginTop: '.3em' } }, [
            el('span', { class: 'oe-sub', text: 'Assigned: ' + p.assigned.length + ' • Deadline: ' + U.fmtDuration(Math.max(0, p.deadline - (s.clock.elapsed - p.startedAt))) }),
            el('div', { class: 'oe-row' }, [btn('Assign Team', 'projectAssign', 'sm', p.id), btn('Cancel', 'cancelProject', 'red sm', p.id)])
          ])
        ])) : el('div', { class: 'oe-empty', text: 'No active projects. Accept a contract below.' }),
        el('div', { class: 'oe-sep' }),
        el('div', { class: 'oe-title', text: 'Completed / Cancelled' }),
        s.projects.filter(p => p.status !== 'active').slice(-8).map(p => el('div', { class: 'oe-row between oe-sub', style: { padding: '.25em' } }, [
          el('span', { text: (p.status === 'completed' ? '✅ ' : '❌ ') + p.name }),
          el('span', { text: p.status === 'completed' ? '+' + U.fmtMoney(p.reward) : p.status })
        ]))
      ]);
    } else if (tab === 'contracts') {
      const offers = B.offers(s);
      body = el('div', { class: 'oe-grid c2' }, offers.map(o => el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-row between' }, [el('b', { text: o.icon + ' ' + o.name }), el('span', { class: 'oe-money', text: U.fmtMoney(o.reward) })]),
        el('div', { class: 'oe-sub', text: 'Client: ' + o.client + ' • ' + o.dept + ' • Min skill ' + o.minSkill }),
        el('div', { class: 'oe-sub', text: 'Reward: +' + o.xp + ' XP • +' + o.rep + ' Reputation • Deadline ' + U.fmtDuration(o.deadline) }),
        el('div', { class: 'oe-row', style: { marginTop: '.4em' } }, [btn('Accept Contract', 'acceptProject', 'green sm', o.templateId + '|' + o.client)])
      ])));
    } else if (tab === 'departments') {
      const co = B.activeCompany(s);
      body = el('div', { class: 'oe-grid c3' }, co.departments.map(d => {
        const count = s.employees.filter(e => e.status === 'active' && e.dept === d.id).length;
        return el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-title', text: d.name + '  Lv.' + d.level }),
          el('div', { class: 'oe-sub', text: count + ' employees • ' + (d.headId ? 'Head assigned' : 'No department head') }),
          btn('Upgrade Dept ' + U.fmtMoney(5000 * d.level), 'upgradeDept', 'green sm', co.id + '|' + d.id)
        ]);
      }));
    } else if (tab === 'reputation') {
      body = el('div', { class: 'oe-grid c2' }, s.companies.map(co => el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-title', text: co.icon + ' ' + co.name }),
        el('div', { class: 'oe-sub', text: co.typeName + ' • Client satisfaction ' + Math.round(co.satisfaction) + '%' }),
        UI.progress(co.reputation, 'gold', 'Reputation ' + Math.round(co.reputation) + '/100'),
        el('div', { class: 'oe-sub', text: 'Higher reputation unlocks better contracts and +35% rewards.' })
      ])));
    } else {
      body = el('div', null, [
        el('div', { class: 'oe-row between' }, [
          el('span', { text: 'Your Companies (' + s.companies.length + '/10) • Active: ' + B.activeCompany(s).name }),
          btn('+ New Company', 'openScreen:newCompany', 'gold sm')
        ]),
        el('div', { class: 'oe-grid c2', style: { marginTop: '.5em' } }, s.companies.map(co => {
          const active = co.id === s.activeCompanyId;
          return el('div', { class: 'oe-card' + (active ? ' gold' : '') }, [
            el('div', { class: 'oe-row between' }, [el('b', { text: co.icon + ' ' + co.name }), el('span', { class: 'oe-pill', text: active ? 'ACTIVE' : 'Lv.' + co.level })]),
            el('div', { class: 'oe-sub', text: co.typeName + ' • Rep ' + Math.round(co.reputation) + ' • Sat ' + Math.round(co.satisfaction) + '%' }),
            moneyLine('Revenue', co.revenue, 'oe-money'), moneyLine('Expenses', co.expenses), moneyLine('Profit', co.profit, co.profit >= 0 ? 'oe-money' : ''),
            el('div', { class: 'oe-row wrap', style: { marginTop: '.4em' } }, [
              !active ? btn('Switch', 'switchCompany', 'sm', co.id) : null,
              btn('Upgrade ' + U.fmtMoney(8000 * co.upgradeLevel * co.upgradeLevel), 'upgradeCompany', 'green sm', co.id),
              btn('Profile', 'companyProfile', 'sm', co.id)
            ])
          ]);
        }))
      ]);
    }
    return frame('Business — Management', tabs, body, { wide: true });
  };

  SCREENS.newCompany = function (s, ui, args) {
    const type = args.type || 'games';
    const def = C.COMPANY_TYPES.find(t => t.id === type);
    const cost = 20000 + s.companies.length * 15000;
    const body = el('div', null, [
      el('div', { class: 'oe-grid c5' }, C.COMPANY_TYPES.map(t => UI.itemCard({
        icon: t.icon, name: t.name, sub: 'Revenue x' + t.base, act: 'pickCompanyType', arg: t.id,
        selected: t.id === type
      }))),
      el('div', { class: 'oe-card dark', style: { marginTop: '.6em' } }, [
        el('div', { class: 'oe-title', text: 'New ' + def.name }),
        el('div', { class: 'oe-sub', text: 'Establishment cost: ' + U.fmtMoney(cost) + ' • Includes 6 departments and its own financial ledger.' }),
        el('div', { class: 'oe-row', style: { marginTop: '.4em' } }, [
          el('input', { id: 'new-company-name', class: 'oe-btn sm', placeholder: def.name + ' Inc.', style: { background: '#fff', color: '#143c75', flex: '1' } }),
          btn('Establish Company', 'createCompany', 'green sm', type)
        ])
      ])
    ]);
    return frame('Business — New Company', null, body, { wide: true });
  };

  /* ---------- 5. FINANCE ---------- */
  SCREENS.finance = function (s, ui, args) {
    const tab = args.tab || 'overview';
    const tabs = UI.tabs([
      { id: 'overview', label: '📊 Overview' }, { id: 'income', label: '💚 Income' },
      { id: 'expense', label: '💸 Expenses' }, { id: 'history', label: '🧾 History' },
      { id: 'stats', label: '📈 Statistics' }
    ], tab, 'screenTab:finance');
    const r = E.computeRates(s);
    let body;
    if (tab === 'income') {
      body = el('div', null, [
        el('div', { class: 'oe-card dark' }, [moneyLine('Total Income Today', s.economy.todayIncome, 'oe-money'), moneyLine('Total Income All Time', s.economy.totalIncome, 'oe-money')]),
        el('div', { class: 'oe-title', style: { margin: '.5em 0 .3em' }, text: 'Income by Room (per 10s)' }),
        ...r.breakdown.map(b => el('div', { class: 'oe-row between oe-card' }, [el('span', { text: b.icon + ' ' + b.name }), el('b', { class: 'oe-money', text: U.fmtMoney(b.amount * 10) })]))
      ]);
    } else if (tab === 'expense') {
      body = el('div', null, [
        el('div', { class: 'oe-grid c3' }, [
          statTile('Salaries /10s', r.wages * 10), statTile('Upkeep /10s', r.upkeep * 10), statTile('Today Expenses', s.economy.todayExpense)
        ]),
        el('div', { class: 'oe-card dark', style: { marginTop: '.5em' } }, [
          el('div', { class: 'oe-title', text: 'Payroll' }),
          ...s.employees.filter(e => e.status === 'active').map(e => el('div', { class: 'oe-row between oe-sub' }, [el('span', { text: e.name }), el('span', { text: U.fmtMoney(e.salary) + '/day' })]))
        ])
      ]);
    } else if (tab === 'history') {
      body = s.economy.transactions.length ? s.economy.transactions.slice(0, 60).map(t => el('div', { class: 'oe-row between', style: { padding: '.3em .5em', borderBottom: '1px solid #9bd3ff', color: t.amount >= 0 ? '#117a30' : '#c03434', fontWeight: '700' } }, [
        el('span', { text: (t.amount >= 0 ? '+' : '') + U.fmtMoney(t.amount) + '  ' + t.reason }),
        el('span', { class: 'oe-sub', text: 'Day ' + t.day })
      ])) : el('div', { class: 'oe-empty', text: 'No transactions yet.' });
    } else if (tab === 'stats') {
      const chart = el('div', { class: 'chart-wrap' }, el('canvas', { id: 'finance-chart' }));
      body = el('div', null, [
        chart,
        el('div', { class: 'oe-grid c4', style: { marginTop: '.5em' } }, [
          statTile('Total Balance', s.player.money), statTile('Assets', r.assets),
          statTile('Net Worth', r.netWorth), statTile('Total Profit', s.player.totalEarned - s.player.totalSpent)
        ]),
        el('div', { class: 'oe-sep' }),
        el('div', { class: 'oe-title', text: 'Company Financial Details' }),
        ...s.companies.map(co => el('div', { class: 'oe-card' }, [
          el('b', { text: co.icon + ' ' + co.name }), moneyLine('Revenue', co.revenue, 'oe-money'), moneyLine('Expenses', co.expenses), moneyLine('Net Profit', co.profit, co.profit >= 0 ? 'oe-money' : '')
        ]))
      ]);
      setTimeout(() => OE.iso.drawChart(document.getElementById('finance-chart'), s.economy.chart), 0);
    } else {
      body = el('div', null, [
        el('div', { class: 'oe-grid c4' }, [
          statTile('Total Balance', s.player.money), statTile('Income /10s', r.incomePerCycle),
          statTile('Expense /10s', r.expensePerCycle), statTile('Net /10s', r.netPerCycle)
        ]),
        el('div', { class: 'oe-card dark', style: { marginTop: '.5em' } }, [
          moneyLine('Daily Income', s.economy.todayIncome, 'oe-money'), moneyLine('Daily Expenses', s.economy.todayExpense),
          moneyLine('Weekly Profit', s.economy.weekIncome - s.economy.weekExpense, 'oe-money'),
          moneyLine('Monthly Profit (est.)', (s.economy.weekIncome - s.economy.weekExpense) * 4, 'oe-money'),
          moneyLine('Assets', r.assets), moneyLine('Liabilities', r.liabilities), moneyLine('Net Worth', r.netWorth, 'oe-money')
        ]),
        el('div', { class: 'oe-row', style: { marginTop: '.5em' } }, [
          btn('Income Details', 'screenTab:finance:income', 'sm'), btn('Expense Details', 'screenTab:finance:expense', 'sm'),
          btn('Transaction History', 'screenTab:finance:history', 'sm')
        ])
      ]);
    }
    return frame('Finance — Income Details', tabs, body, { wide: true });
  };
  function statTile(label, val) { return el('div', { class: 'stat-tile' }, [el('b', { text: U.fmtMoney(val) }), el('span', { text: label })]); }

  /* ---------- 6. MISSIONS ---------- */
  SCREENS.missions = function (s, ui, args) {
    const tab = args.tab || 'Main';
    const tabs = UI.tabs(C.MISSIONS.reduce((a, m) => { if (!a.includes(m.cat)) a.push(m.cat); return a; }, []).concat(['Achievements'])
      .map(c => ({ id: c, label: c })), tab, 'screenTab:missions');
    let body;
    if (tab === 'Achievements') {
      body = el('div', { class: 'oe-grid c3' }, C.ACHIEVEMENTS.map(a => {
        const done = !!s.achievements.unlocked[a.id];
        return el('div', { class: 'oe-card' + (done ? ' gold' : '') }, [
          el('div', { class: 'oe-row' }, [el('span', { style: { fontSize: '2em' }, text: a.icon }),
            el('div', null, [el('b', { text: a.name }), el('div', { class: 'oe-sub', text: a.desc })])]),
          UI.progress(100 * U.clamp((S.getStateStats(s)[a.stat] || 0) / a.target, 0, 1), 'green'),
          el('div', { class: 'oe-sub', text: done ? '✅ Unlocked' : 'Reward: ' + U.fmtMoney(a.reward.money || 0) + ' / ' + (a.reward.gems || 0) + ' 💎' })
        ]);
      }));
    } else {
      const list = C.MISSIONS.filter(m => m.cat === tab);
      body = list.map(m => {
        const cur = P.missionProgress(s, m);
        const done = cur >= m.target, claimed = !!s.missions.claimed[m.id];
        return el('div', { class: 'oe-card' }, [
          el('div', { class: 'oe-row between' }, [
            el('div', { class: 'oe-grow' }, [
              el('b', { text: m.title }),
              UI.progress(100 * cur / m.target, done ? 'green' : '', cur + '/' + m.target),
              el('div', { class: 'oe-sub', text: 'Reward: ' + U.fmtMoney(m.reward.money || 0) + (m.reward.gems ? ' • ' + m.reward.gems + ' 💎' : '') + (m.reward.xp ? ' • +' + m.reward.xp + ' XP' : '') })
            ]),
            claimed ? el('span', { class: 'oe-pill green', text: 'CLAIMED' }) :
              done ? btn('Claim', 'claimMission', 'green', m.id) : btn('Go To', 'missionGoto', 'sm', m.cat)
          ])
        ]);
      });
    }
    return frame('Missions — ' + tab, tabs, body, { wide: true });
  };

  /* ---------- 7. RESEARCH ---------- */
  SCREENS.research = function (s, ui, args) {
    const active = s.research.active;
    const body = el('div', null, [
      active ? el('div', { class: 'oe-card dark' }, [
        el('b', { text: '🔬 Researching: ' + (C.RESEARCH.find(t => t.id === active.id) || {}).name }),
        UI.progress(100 * (1 - (active.ends - s.clock.elapsed) / Math.max(1, active.duration)), 'blue', U.fmtDuration(active.ends - s.clock.elapsed))
      ]) : null,
      el('div', { class: 'oe-grid c4', style: { marginTop: '.4em' } }, C.RESEARCH.map(t => {
        const done = !!s.research.completed[t.id];
        const reqOk = t.req.every(r => s.research.completed[r]);
        return el('div', { class: 'oe-card' + (done ? ' gold' : '') }, [
          el('div', { class: 'oe-row' }, [el('span', { style: { fontSize: '1.8em' }, text: t.icon }), el('b', { text: t.name })]),
          el('div', { class: 'oe-sub', text: t.desc }),
          el('div', { class: 'oe-sub', text: t.req.length ? 'Requires: ' + t.req.map(r => (C.RESEARCH.find(x => x.id === r) || {}).name).join(', ') : 'No prerequisites' }),
          done ? el('span', { class: 'oe-pill green', text: 'RESEARCHED' }) :
            btn('Research ' + U.fmtMoney(t.cost) + (t.gems ? ' + ' + t.gems + '💎' : ''), 'startResearch', reqOk ? 'green sm' : 'gray sm', t.id)
        ]);
      }))
    ]);
    return frame('Research — AI Technology', null, body, { wide: true });
  };

  /* ---------- 8. SHOP ---------- */
  SCREENS.shop = function (s, ui, args) {
    const tab = args.tab || 'furniture';
    const tabs = UI.tabs([
      { id: 'furniture', label: '🪑 Furniture' }, { id: 'gems', label: '💎 Gems' },
      { id: 'upgrades', label: '⬆️ Upgrades' }, { id: 'inventory', label: '📦 Inventory' }
    ], tab, 'screenTab:shop');
    let body;
    if (tab === 'gems') {
      const pack = C.GEM_PACKS[0];
      const cd = Math.max(0, Math.ceil((s.player.freeGemsAt - Date.now()) / 1000));
      body = el('div', null, [
        el('div', { class: 'gem-hero' }, [
          el('div', { class: 'oe-row' }, [el('span', { style: { fontSize: '2.4em' }, text: '💎' }), el('b', { style: { fontSize: '1.3em' }, text: 'x10' })]),
          el('div', { class: 'oe-col' }, [el('b', { text: 'Free Gems Daily' }), btn(cd ? U.fmtDuration(cd) : 'Claim 10 💎', 'buyGemPack', cd ? 'gray' : 'green', 'free_daily')])
        ]),
        el('div', { class: 'oe-grid c3', style: { marginTop: '.5em' } }, C.GEM_PACKS.slice(1).map(p => el('div', { class: 'gem-pack' }, [
          el('div', { class: 'oe-sub', text: p.name }),
          el('div', { class: 'big', text: '💎' }),
          el('div', { class: 'oe-title', text: p.gems }),
          btn('Buy ' + U.fmtMoney(p.cost), 'buyGemPack', 'gold sm', p.id)
        ])))
      ]);
    } else if (tab === 'upgrades') {
      body = el('div', { class: 'oe-grid c2' }, [
        el('div', { class: 'oe-card dark' }, [el('b', { text: '⚡ Power Room Gen ' + s.player.powerLevel }), el('div', { class: 'oe-sub', text: 'Output +40% per level, max energy +10.' }), btn('Upgrade ' + U.fmtMoney(30000 * s.player.powerLevel), 'upgradePower', 'green sm')]),
        el('div', { class: 'oe-card dark' }, [el('b', { text: '💼 Manager Office Lv.' + s.player.managerOfficeLevel }), el('div', { class: 'oe-sub', text: 'Income bonus +25% per level.' }), btn('Upgrade ' + U.fmtMoney(50000 * s.player.managerOfficeLevel), 'upgradeManagerOffice', 'green sm')])
      ]);
    } else if (tab === 'inventory') {
      const keys = Object.keys(s.inventory).filter(k => s.inventory[k] > 0);
      body = keys.length ? el('div', { class: 'oe-grid c5' }, keys.map(k => {
        const f = C.FURNITURE.find(z => z.id === k);
        return UI.itemCard({ icon: f.icon, name: f.name, price: 'x' + s.inventory[k], act: 'inventoryToRoom', arg: k, btn: 'Place' });
      })) : el('div', { class: 'oe-empty', text: 'Your inventory is empty.' });
    } else {
      body = el('div', { class: 'oe-grid c5' }, C.FURNITURE.map(f => UI.itemCard({
        icon: f.icon, name: f.name, sub: '+$' + f.income + '/cycle • Mood +' + f.mood,
        price: U.fmtMoney(f.cost), locked: s.player.level < f.reqLevel,
        badge: s.player.level < f.reqLevel ? 'Lv.' + f.reqLevel : null,
        act: 'buyFurniture', arg: f.id, btn: 'Buy'
      })));
    }
    return frame('Shop — Main Shop', tabs, body, { wide: true });
  };

  /* ---------- 9. SETTINGS ---------- */
  SCREENS.settings = function (s, ui, args) {
    const q = s.settings.quality;
    const body = el('div', { class: 'oe-grid c2' }, [
      el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-title', text: '🎮 Graphics & Audio' }),
        UI.settingRow('Graphics Quality', UI.tabs(['LOW', 'MEDIUM', 'HIGH', 'AUTO'].map(x => ({ id: x, label: x })), s.settings.graphics, 'setGraphics')),
        UI.settingRow('Active Profile', el('span', { class: 'oe-pill', text: q })),
        UI.settingRow('Sound Effects', UI.toggle(s.settings.sound, 'toggleSetting', 'sound')),
        UI.settingRow('Music', UI.toggle(s.settings.music, 'toggleSetting', 'music')),
        UI.settingRow('Language', UI.tabs([{ id: 'en', label: 'English' }, { id: 'bn', label: 'বাংলা' }], s.settings.language, 'setLanguage'))
      ]),
      el('div', { class: 'oe-card' }, [
        el('div', { class: 'oe-title', text: '💾 Save Data (Offline)' }),
        UI.settingRow('Save Slot', el('div', { class: 'oe-row' }, [1, 2, 3].map(i => btn('Slot ' + i, 'selectSaveSlot', s.settings.saveSlot === i ? 'green xs' : 'xs', i)))),
        btn('Save Game Now', 'manualSave', 'green sm'),
        btn('Load / Manage Saves', 'openPopup:saveSlots', 'sm'),
        el('div', { class: 'oe-sep' }),
        btn('Pause Game', 'openPopup:pause', 'sm'),
        btn('Exit Game', 'openPopup:exit', 'red sm')
      ])
    ]);
    return frame('Settings — Preferences', null, body);
  };

  OE.screenFrame = frame;
  OE.screenHelpers = { moneyLine, statTile, empTile };
})(typeof globalThis !== 'undefined' ? globalThis : this);
