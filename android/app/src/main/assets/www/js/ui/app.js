/* Office Empire — Application controller, HUD, router & Android touch input */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, W = OE.world, EMP = OE.employees,
    B = OE.business, P = OE.progression, SAVE = OE.save, UI = OE.ui, el = UI.el, btn = UI.btn;
  const LBL = {
    en: { Build: 'Build', Rooms: 'Rooms', Employees: 'Employees', Business: 'Business', Finance: 'Finance', Missions: 'Missions', Settings: 'Settings', More: 'More',
      Shop: 'Shop', Achievements: 'Achievements', Research: 'Research', Upgrade: 'Upgrade' },
    bn: { Build: 'নির্মাণ', Rooms: 'রুম', Employees: 'কর্মচারী', Business: 'ব্যবসা', Finance: 'অর্থ', Missions: 'মিশন', Settings: 'সেটিংস', More: 'আরও',
      Shop: 'দোকান', Achievements: 'অর্জন', Research: 'গবেষণা', Upgrade: 'আপগ্রেড' }
  };

  class App {
    constructor() {
      this.ui = { screen: null, screenArgs: {}, popup: null, popupData: null, selectedBuilding: null, selectedRoom: null, selectedEmployee: null, roomPlace: null, moveFurniture: null, messageTab: 'Offices', placementType: null };
      this.splashEl = null;
      this.audio = new AudioManager();
      this.load();
      this.mount();
      this.bindEvents();
      this.startLoop();
    }
    get s() { return OE.game.state; }
    load() {
      let loaded = null;
      const lastSlot = (() => { try { return Number(localStorage.getItem('oe_last_slot') || 1); } catch (e) { return 1; } })();
      for (const slot of [lastSlot, 1, 2, 3]) {
        const r = SAVE.loadGame(slot);
        if (r.ok) { loaded = r; this.slot = slot; break; }
      }
      OE.createGame(loaded ? loaded.state : null);
      if (loaded) {
        if (loaded.recovered) setTimeout(() => UI.toast('Save recovered from backup!', 'good'), 1200);
        if (loaded.offline) setTimeout(() => this.openPopup('offline', loaded.offline), 900);
      } else this.slot = 1;
      this.ui.quality = OE.game.state.settings.quality;
    }
    mount() {
      this.renderer = new OE.iso.IsoRenderer(document.getElementById('world'), () => OE.game && OE.game.state, () => this.ui);
      this.renderHUD();
    }
    bindEvents() {
      window.addEventListener('resize', () => this.renderer.resize());
      document.addEventListener('click', e => this.onClick(e));
      document.addEventListener('change', e => this.onChange(e));
      document.addEventListener('pointerdown', e => {
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-backdrop') === '1' && !['event', 'offline', 'levelUp', 'projectCompleted', 'achievement', 'missionClaimed', 'purchase', 'trainingCompleted', 'spinResult'].includes(this.ui.popup)) {
          this.closePopup();
        }
      });
      this.bindWorldInput(document.getElementById('world'));
      window.addEventListener('keydown', e => {
        if (e.key === 'Escape' || e.key === 'Backspace') this.onBack();
      });
      // Wire Android JS bridge back key
      window.AndroidBack = () => this.onBack();

      OE.bus.on('uiRefresh', () => this.refresh());
      OE.bus.on('toast', t => UI.toast(t.text, t.kind));
      OE.bus.on('levelUp', d => { this.audio.play('level'); this.openPopup('levelUp', d); });
      OE.bus.on('projectCompleted', d => { this.audio.play('success'); this.openPopup('projectCompleted', d); });
      OE.bus.on('achievementUnlocked', d => { this.audio.play('success'); this.openPopup('achievement', d); });
      OE.bus.on('missionClaimed', d => { this.audio.play('coin'); this.openPopup('missionClaimed', d); });
      OE.bus.on('trainingCompleted', d => { this.audio.play('success'); this.openPopup('trainingCompleted', d); });
      OE.bus.on('eventTriggered', d => this.openPopup('event', d));
      OE.bus.on('spinResult', d => this.openPopup('spinResult', d));
      OE.bus.on('purchase', d => { this.audio.play('coin'); if (d && d.name) this.openPopup('purchase', d); });
      OE.bus.on('newCompany', d => this.openPopup('newCompany', { company: d }));
      OE.bus.on('constructionDone', () => { this.audio.play('success'); UI.toast('Construction complete!', 'good'); });
      OE.bus.on('notification', n => { if (n.kind === 'danger') UI.toast(n.title + ': ' + n.body, 'bad'); });
      OE.bus.on('saved', () => UI.toast('Game saved', 'good'));
    }

    /* ---- HUD ---- */
    renderHUD() {
      const s = this.s, L = LBL[s.settings.language] || LBL.en;
      const host = document.getElementById('hud-root') || (() => {
        const d = el('div', { id: 'hud-root' }); document.getElementById('app').appendChild(d); return d;
      })();
      host.innerHTML = '';
      const rates = E.computeRates(s);
      const day = Math.floor(s.clock.elapsed / C.DAY_SECONDS) + 1;
      const hour = Math.floor((s.clock.elapsed % C.DAY_SECONDS) / C.DAY_SECONDS * 24);
      const minute = Math.floor((s.clock.elapsed % (C.DAY_SECONDS / 24)) / (C.DAY_SECONDS / 24) * 60);
      const unread = s.notifications.filter(n => !n.read).length;

      const level = el('div', { class: 'level-badge', 'data-act': 'advisor' },
        [el('small', { text: 'LV.' }), el('b', { text: s.player.level }),
         el('small', { text: s.player.xp + '/' + (500 + s.player.level * 250) })]);
      const money = el('div', { class: 'hud-pill', 'data-act': 'hudFinance' },
        [el('span', { html: OE.sprites.currencySVG('cash') }), el('span', { text: U.fmtMoney(s.player.money) }), el('span', { class: 'plus', text: '+' })]);
      const gems = el('div', { class: 'hud-pill', 'data-act': 'openScreen:shop:gems' },
        [el('span', { html: OE.sprites.currencySVG('gem') }), el('span', { text: U.fmtNum(s.player.gems) }), el('span', { class: 'plus', text: '+' })]);
      const energy = el('div', { class: 'hud-pill', 'data-act': 'openScreen:powerRoom' },
        [el('span', { html: OE.sprites.currencySVG('energy') }), el('span', { text: s.player.energy + '/' + s.player.maxEnergy }), el('span', { class: 'plus', text: '+' })]);
      const rate = el('div', { class: 'hud-pill hud-rate', 'data-act': 'openScreen:finance' },
        [el('span', { html: OE.sprites.currencySVG('cash') }), el('span', { text: U.fmtMoney(rates.incomePerCycle) + '/10s' })]);
      const timer = el('div', { class: 'hud-pill', 'data-act': 'openScreen:statistics' },
        [el('span', { html: OE.sprites.currencySVG('clock') }), el('div', { class: 'hud-time' }, [el('span', { text: 'Day ' + day }), el('span', { text: String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0') + ' AM' })])]);
      const top = el('div', { class: 'hud-top' }, [
        level,
        el('div', { class: 'hud-pills' }, [el('div', { class: 'hud-row' }, [money, gems, energy]), el('div', { class: 'hud-row' }, [rate, timer])]),
        el('div', { class: 'hud-tools' }, [
          el('button', { class: 'oe-icon-btn', 'data-act': 'openScreen:notifications' }, ['🔔', unread ? el('span', { class: 'dot-alert' }) : null]),
          el('button', { class: 'oe-icon-btn', 'data-act': 'openPopup:pause' }, '⚙️')
        ])
      ]);

      // Left mission cards + minimap
      const main = C.MISSIONS.find(m => m.id === 'm_million');
      const daily = C.MISSIONS.find(m => m.id === 'd_income');
      const mc = el('div', { class: 'mission-mini', 'data-act': 'openScreen:missions:Main' }, [
        el('div', { class: 't' }, ['🎯 ', el('span', { text: 'Main Mission' }), ' 🎁']),
        el('div', { class: 'd', text: main.title }),
        UI.progress(100 * U.clamp(s.player.totalEarned / main.target, 0, 1), 'gold', Math.round(100 * U.clamp(s.player.totalEarned / main.target, 0, 1)) + '%')
      ]);
      const dc = el('div', { class: 'mission-mini', 'data-act': 'openScreen:dailyTasks' }, [
        el('div', { class: 't' }, ['📅 ', el('span', { text: 'Daily Mission' }), ' 💎']),
        el('div', { class: 'd', text: 'Daily tasks (' + C.MISSIONS.filter(m => m.cat === 'Daily' && P.missionProgress(s, m) >= m.target && !s.missions.claimed[m.id]).length + '/' + C.MISSIONS.filter(m => m.cat === 'Daily').length + ')' }),
        UI.progress(100 * C.MISSIONS.filter(m => m.cat === 'Daily').filter(m => P.missionProgress(s, m) >= m.target).length / C.MISSIONS.filter(m => m.cat === 'Daily').length, 'blue')
      ]);
      const mini = el('div', { class: 'minimap', 'data-act': 'openScreen:cityMap' }, el('canvas', { id: 'minimap-canvas', width: 130, height: 94 }));
      const left = el('div', { class: 'hud-left' }, [mc, dc, mini]);

      // Right shortcuts + advisor
      const advisor = el('div', { class: 'advisor', 'data-act': 'advisor' }, [
        el('div', { class: 'bubble', text: 'Your business is growing! Keep it up!' }),
        el('div', { style: { fontSize: '2.8em' }, text: '👩‍💼' })
      ]);
      const right = el('div', { class: 'hud-right' }, [
        el('div', { class: 'shortcut', 'data-act': 'openScreen:shop' }, [el('span', { class: 'ic', text: '🛍️' }), el('span', { text: L.Shop })]),
        el('div', { class: 'shortcut', 'data-act': 'openScreen:missions:Achievements' }, [el('span', { class: 'ic', text: '🏆' }), el('span', { text: L.Achievements })]),
        el('div', { class: 'shortcut', 'data-act': 'openScreen:research' }, [el('span', { class: 'ic', text: '🔬' }), el('span', { text: L.Research })]),
        el('div', { class: 'shortcut', 'data-act': 'openScreen:build:upgrade' }, [el('span', { class: 'ic', text: '⬆️' }), el('span', { text: L.Upgrade })]),
        advisor
      ]);

      // Bottom nav
      const nav = [
        ['🏗️', 'Build', 'build'], ['🪑', 'Rooms', 'rooms'], ['👔', 'Employees', 'employees'],
        ['📈', 'Business', 'business'], ['💰', 'Finance', 'finance'], ['🎯', 'Missions', 'missions'],
        ['⚙️', 'Settings', 'settings'], ['🔳', 'More', 'more']
      ];
      const bottom = el('div', { class: 'hud-bottom' }, nav.map(([ic, key, route]) =>
        el('button', { class: 'nav-btn' + (this.ui.screen === route ? ' hi' : ''), 'data-act': 'openScreen:' + route, 'data-arg': '' },
          [el('span', { class: 'ic', text: ic }), el('span', { text: L[key] })])));

      host.append(top, left, right, bottom);
      OE.iso.drawMinimap(document.getElementById('minimap-canvas'), s);
    }
    updateHUD() { this.renderHUD(); }

    /* ---- Screens & Popups ---- */
    openScreen(name, args) {
      args = args || {};
      if (!OE.screens[name]) { UI.toast('Unknown screen: ' + name, 'bad'); return; }
      this.closePopup();
      this.ui.screen = name; this.ui.screenArgs = args;
      this.renderScreen();
      this.audio.play('tap');
    }
    renderScreen() {
      const layer = document.getElementById('screen-layer');
      layer.innerHTML = '';
      if (!this.ui.screen) return;
      try {
        const node = OE.screens[this.ui.screen](this.s, this.ui, this.ui.screenArgs || {});
        if (node) layer.appendChild(node);
      } catch (err) { console.error('[screen]', this.ui.screen, err); layer.appendChild(el('div', { class: 'popup-backdrop' }, el('div', { class: 'oe-panel popup-panel' }, el('div', { class: 'oe-body', text: 'Screen error: ' + err.message })))); }
      this.renderHUD();
    }
    closeScreen() {
      this.ui.screen = null; this.ui.screenArgs = {}; this.ui.roomPlace = null; this.ui.moveFurniture = null;
      document.getElementById('screen-layer').innerHTML = '';
      this.renderHUD();
    }
    openPopup(name, data) {
      if (!OE.popups[name]) return;
      this.ui.popup = name; this.ui.popupData = data;
      this.renderPopup();
    }
    renderPopup() {
      const layer = document.getElementById('popup-layer');
      layer.innerHTML = '';
      if (!this.ui.popup) return;
      try {
        const node = OE.popups[this.ui.popup](this.s, this.ui.popupData);
        if (node) layer.appendChild(node);
      } catch (err) { console.error('[popup]', this.ui.popup, err); }
    }
    closePopup() { this.ui.popup = null; this.ui.popupData = null; document.getElementById('popup-layer').innerHTML = ''; }
    refresh() { this.renderHUD(); if (this.ui.screen) this.renderScreen(); if (this.ui.popup) this.renderPopup(); }
    onBack() {
      if (this.ui.popup && !['event', 'offline', 'levelUp', 'projectCompleted', 'achievement', 'missionClaimed', 'purchase', 'trainingCompleted', 'spinResult'].includes(this.ui.popup)) return this.closePopup();
      if (this.ui.screen) return this.closeScreen();
      this.openPopup('pause');
    }

    /* ---- World input ---- */
    bindWorldInput(cv) {
      let dragging = false, startX = 0, startY = 0, panX = 0, panY = 0, moved = false, pinchD = 0, pinchZ = 1;
      cv.addEventListener('pointerdown', e => {
        if (this.ui.screen || this.ui.popup) return;
        dragging = true; moved = false; startX = e.clientX; startY = e.clientY;
        panX = this.renderer.panX; panY = this.renderer.panY;
        cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', e => {
        if (!dragging) return;
        const dx = e.clientX - startX, dy = e.clientY - startY;
        if (Math.hypot(dx, dy) > 8) moved = true;
        this.renderer.panX = U.clamp(panX + dx, -this.renderer.w * .55, this.renderer.w * .55);
        this.renderer.panY = U.clamp(panY + dy, -this.renderer.h * .55, this.renderer.h * .55);
      });
      cv.addEventListener('pointerup', e => {
        if (!dragging) return;
        dragging = false;
        if (!moved) this.onWorldTap(e.clientX, e.clientY);
      });
      cv.addEventListener('wheel', e => {
        if (this.ui.screen || this.ui.popup) return;
        e.preventDefault();
        this.renderer.zoom = U.clamp(this.renderer.zoom * (e.deltaY > 0 ? .92 : 1.08), .65, 1.9);
      }, { passive: false });
      cv.addEventListener('touchmove', e => {
        if (e.touches.length === 2) {
          const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
          if (pinchD) this.renderer.zoom = U.clamp(pinchZ * d / pinchD, .65, 1.9);
          else { pinchD = d; pinchZ = this.renderer.zoom; }
        }
      }, { passive: true });
      cv.addEventListener('touchend', () => { pinchD = 0; });
    }
    onWorldTap(px, py) {
      const s = this.s;
      const tile = this.renderer.screenToTile(px, py);
      if (s.world.placement && s.world.placement.type) {
        const mode = s.world.placement.mode;
        if (mode === 'relocate') {
          const r = W.relocateBuilding(s, s.world.placement.buildingId, tile.x, tile.y);
          if (r.ok) { UI.toast('Building relocated!', 'good'); s.world.placement = null; this.refresh(); }
          else UI.toast(r.reason, 'bad');
          return;
        }
        const r = W.startConstruction(s, s.world.placement.type, tile.x, tile.y);
        if (r.ok) {
          s.world.placement = null;
          UI.toast('Construction started: ' + r.building.name, 'good');
          this.openPopup('construction', { building: r.building });
        } else UI.toast(r.reason, 'bad');
        return;
      }
      const b = W.buildingAt(s, tile.x, tile.y);
      if (b) {
        this.ui.selectedBuilding = b.id;
        this.openPopup('buildingInfo', b.id);
      }
    }

    /* ---- Delegated click dispatcher ---- */
    onClick(e) {
      const node = e.target.closest && e.target.closest('[data-act]');
      if (!node) return;
      const act = node.getAttribute('data-act'), arg = node.getAttribute('data-arg');
      if (!act) return;
      e.preventDefault();
      this.dispatch(act, arg, node);
    }
    onChange(e) {
      const node = e.target;
      if (node.getAttribute && node.getAttribute('data-act') === 'doChangeDept') {
        this.dispatch('doChangeDept', node.value + '|' + this.ui.selectedEmployee);
      }
    }
    dispatch(act, arg, node) {
      const s = this.s; let r;
      const parts = act.split(':');
      const p = parts[0];

      // Generic prefix actions
      if (p === 'openScreen') {
        const args = {};
        if (parts[2]) args.tab = parts[2];
        if (parts[3]) args[parts[2]] = parts[3];
        return this.openScreen(parts[1], arg ? Object.assign(args, { sub: arg }) : args);
      }
      if (p === 'openPopup') return this.openPopup(parts[1], parts[2] || null);
      if (p === 'openFeature') {
        const v = parts[1];
        if (v.startsWith('missions:')) return this.openScreen('missions', { tab: v.split(':')[1] });
        return this.openScreen(v);
      }
      if (p === 'screenTab') {
        const key = parts[1], val = arg || parts[2];
        return this.openScreen(key, Object.assign({}, this.ui.screenArgs, { tab: val }));
      }
      if (p === 'district') return this.doDistrict(parts[1]);

      switch (act) {
        case 'closePopup': return this.closePopup();
        case 'closeScreen': return this.closeScreen();
        case 'buildCat': return this.openScreen('build', Object.assign({}, this.ui.screenArgs, { cat: arg }));
        case 'roomCat': return this.openScreen('rooms', Object.assign({}, this.ui.screenArgs, { cat: arg, tab: 'add' }));
        case 'furnitureCat': return this.openScreen('rooms', Object.assign({}, this.ui.screenArgs, { cat: arg, tab: 'furniture' }));
        case 'employeeDept': return this.openScreen('employees', Object.assign({}, this.ui.screenArgs, { dept: arg }));
        case 'messageTab': this.ui.messageTab = arg; return this.refresh();
        case 'pickBuilding':
          s.world.placement = { type: arg, x: 5, y: 2, mode: 'build' };
          UI.toast('Tap a green tile on the map to place ' + C.BUILDINGS.find(b => b.id === arg).name, 'good');
          return this.closeScreen();
        case 'startRelocate':
          s.world.placement = { type: null, buildingId: arg, mode: 'relocate' };
          UI.toast('Tap a free tile to relocate this building.', 'good');
          return this.closeScreen();
        case 'finishConstruction': {
          const b = s.world.buildings.find(x => x.id === arg);
          if (!b) return;
          if (!E.spend(s, 0, 20, 'Instant construction', 'upgrade')) return UI.toast('Need 20 gems', 'bad');
          W.finishConstruction(s, b); return this.refresh();
        }
        case 'upgradeBuilding': r = W.upgradeBuilding(s, arg); break;
        case 'renovateBuilding': r = W.renovateBuilding(s, arg); break;
        case 'buildingInfo': return this.openPopup('buildingInfo', arg);
        case 'addRoom': {
          const bId = (this.ui.selectedBuilding && s.world.buildings.some(x => x.id === this.ui.selectedBuilding && x.built))
            ? this.ui.selectedBuilding : (s.world.buildings.find(x => x.built) || {}).id;
          r = W.addRoom(s, bId, arg);
          if (r.ok) { this.ui.selectedRoom = r.room.id; this.openScreen('rooms', { tab: 'interior', roomId: r.room.id }); }
          break;
        }
        case 'openRoom': this.ui.selectedRoom = arg; return this.openScreen('rooms', { tab: 'interior', roomId: arg });
        case 'upgradeRoom': r = W.upgradeRoom(s, arg); break;
        case 'assignStaff': return this.openPopup('assignStaff', arg);
        case 'assignRoomTo': {
          const [eid, rid] = arg.split('|'); r = EMP.assignRoom(s, eid, rid); break;
        }
        case 'buyFurniture': r = W.buyFurniture(s, arg, 1); break;
        case 'selectPlaceItem': {
          const cur = this.ui.roomPlace;
          this.ui.roomPlace = cur && cur.item === arg ? null : { item: arg, x: 0, y: 0, rot: 0 };
          return this.renderScreen();
        }
        case 'rotatePlace':
          if (this.ui.roomPlace) { this.ui.roomPlace.rot = ((this.ui.roomPlace.rot || 0) + 1) % 4; return this.renderScreen(); }
          break;
        case 'cancelPlace': this.ui.roomPlace = null; return this.renderScreen();
        case 'inventoryToRoom': {
          this.ui.roomPlace = { item: arg, x: 0, y: 0, rot: 0 };
          const room = s.rooms.find(x => x.id === (this.ui.selectedRoom || (s.rooms[0] || {}).id));
          return this.openScreen('rooms', { tab: 'interior', roomId: room ? room.id : null });
        }
        case 'hireEmployee': r = EMP.hire(s, arg); if (r.ok) UI.toast('Welcome ' + r.employee.name + '!', 'good'); break;
        case 'refreshCandidates': EMP.refreshCandidates(s); this.audio.play('tap'); return this.refresh();
        case 'selectTrainEmp': this.ui.selectedEmployee = arg; return this.refresh();
        case 'startTraining': {
          const [cid, eid] = arg.split('|');
          r = EMP.startTraining(s, eid, cid);
          if (r.ok) UI.toast('Training started!', 'good');
          break;
        }
        case 'employeeProfile': this.ui.selectedEmployee = arg; return this.openScreen('employees', { tab: 'profile', empId: arg });
        case 'promoteEmployee': r = EMP.promote(s, arg); if (r.ok) UI.toast('Promoted!', 'good'); break;
        case 'bonusEmployee': r = EMP.giveBonus(s, arg); if (r.ok) UI.toast('Bonus paid — morale up!', 'good'); break;
        case 'trainEmployee': this.ui.selectedEmployee = arg; return this.openScreen('employees', { tab: 'training', empId: arg });
        case 'fireEmployee': r = EMP.fire(s, arg); if (r.ok) UI.toast('Employee dismissed', 'good'); break;
        case 'doChangeDept': r = EMP.assignDept(s, arg.split('|')[1], arg.split('|')[0]); break;

        case 'pickCompanyType': return this.openScreen('newCompany', { type: arg });
        case 'createCompany': {
          const nm = (document.getElementById('new-company-name') || {}).value || '';
          r = B.createCompany(s, arg, nm.trim() || undefined);
          break;
        }
        case 'switchCompany': r = B.switchCompany(s, arg); break;
        case 'upgradeCompany': r = B.upgradeCompany(s, arg); break;
        case 'upgradeDept': { const [cid, did] = arg.split('|'); r = B.upgradeDepartment(s, cid, did); break; }
        case 'companyProfile': return this.openScreen('companyOverview');
        case 'acceptProject': {
          const offer = B.offers(s).find(o => o.templateId + '|' + o.client === arg);
          r = offer ? B.acceptProject(s, offer) : { ok: false, reason: 'Offer expired' };
          if (r.ok) UI.toast('Contract accepted! Team assigned.', 'good');
          break;
        }
        case 'cancelProject': r = B.cancelProject(s, arg); break;
        case 'projectAssign': return this.openPopup('projectAssign', arg);
        case 'toggleProjectEmp': { const [pid, eid] = arg.split('|'); r = B.toggleAssignment(s, pid, eid); break; }

        case 'claimMission': r = P.claimMission(s, arg); break;
        case 'missionGoto': {
          const map = { Main: 'missions', Daily: 'dailyTasks', Weekly: 'missions', Business: 'business', Construction: 'build', Employee: 'employees', Financial: 'finance', Special: 'missions' };
          return this.openScreen(map[arg] || 'missions', { tab: arg });
        }
        case 'startResearch': r = P.startResearch(s, arg); if (r.ok) UI.toast('Research started!', 'good'); break;

        case 'buyGemPack': r = P.buyGemPack(s, arg); break;
        case 'doSpin': this.closePopup(); r = P.spin(s); break;
        case 'buySpinTicket': r = P.buySpinTicket(s); break;
        case 'collectPiggy': r = P.collectPiggy(s); break;
        case 'upgradePower': r = P.upgradePower(s); break;
        case 'upgradeManagerOffice': r = P.upgradeManagerOffice(s); break;
        case 'readNotification': {
          const n = s.notifications.find(x => x.id === arg); if (n) n.read = true;
          return this.refresh();
        }
        case 'nextAdvisor': s.player.advisorIndex++; return this.refresh();
        case 'advisor': return this.openPopup('advisor');

        case 'setGraphics': s.settings.graphics = arg; this.renderer.setQuality(arg === 'AUTO' ? 'MEDIUM' : arg); if (arg === 'AUTO') this.renderer.autoQuality(); s.settings.quality = this.renderer.quality; SAVE.save(s, { silent: true }); return this.refresh();
        case 'toggleSetting': s.settings[arg] = !s.settings[arg]; SAVE.save(s, { silent: true }); return this.refresh();
        case 'setLanguage': s.settings.language = arg; SAVE.save(s, { silent: true }); return this.refresh();
        case 'selectSaveSlot': s.settings.saveSlot = Number(arg); this.slot = Number(arg); SAVE.save(s, { silent: true }); return this.refresh();
        case 'manualSave': r = SAVE.save(s, { backup: true }); break;
        case 'saveToSlot': {
          const slot = Number(arg); s.settings.saveSlot = slot; this.slot = slot;
          try { localStorage.setItem('oe_last_slot', String(slot)); } catch (e) {}
          r = SAVE.save(s, { slot, backup: true });
          if (r.ok) { UI.toast('Saved to Slot ' + slot, 'good'); this.closePopup(); }
          break;
        }
        case 'loadFromSlot': {
          const lr = SAVE.loadGame(Number(arg));
          if (lr.ok) {
            OE.createGame(lr.state); this.slot = Number(arg); s.settings.saveSlot = Number(arg);
            try { localStorage.setItem('oe_last_slot', String(arg)); } catch (e) {}
            this.closePopup(); this.closeScreen(); this.renderer.setQuality(s.settings.graphics === 'AUTO' ? 'MEDIUM' : s.settings.graphics);
            if (lr.offline) this.openPopup('offline', lr.offline);
            UI.toast('Game loaded', 'good'); return;
          }
          return UI.toast(lr.reason, 'bad');
        }
        case 'deleteSlot': SAVE.deleteSlot(Number(arg)); return this.refresh();
        case 'resumeGame': s.clock.paused = false; return this.closePopup();
        case 'confirmExit': SAVE.save(s, { backup: true }); s.clock.paused = true; return this.closePopup();
        case 'resolveEvent': P.resolveEvent(s, arg); return this.closePopup();
        case 'hudFinance': return this.openScreen('finance');
        default: return;
      }
      if (r && r.ok === false) UI.toast(r.reason || 'Action unavailable', 'bad');
      else if (r && r.ok) { this.audio.play('tap'); this.refresh(); }
    }
    doDistrict(id) {
      const r = P.setDistrict(this.s, id);
      if (r.ok) {
        UI.toast(r.already ? 'Travelled to ' + C.DISTRICTS.find(d => d.id === id).name : 'District unlocked!', 'good');
        this.refresh();
      } else UI.toast(r.reason, 'bad');
    }

    /* ---- Main loop ---- */
    startLoop() {
      let last = performance.now(), hudAcc = 0;
      const tick = now => {
        const dt = Math.min(.25, (now - last) / 1000); last = now;
        OE.game.step(dt);
        this.renderer.draw();
        hudAcc += dt;
        if (hudAcc >= .35) { hudAcc = 0; this.updateHUD(); if (this.ui.screen) this.renderScreen(); if (this.ui.popup && ['spin', 'piggy', 'construction', 'dailyTasks'].includes(this.ui.popup)) this.renderPopup(); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  /* ---- Lightweight offline WebAudio SFX (no external files) ---- */
  class AudioManager {
    constructor() { this.ctx = null; }
    play(kind) {
      const s = OE.game && OE.game.state;
      if (!s || !s.settings.sound) return;
      try {
        this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        const freq = kind === 'coin' ? 880 : kind === 'success' ? 660 : kind === 'level' ? 523 : 440;
        o.type = kind === 'tap' ? 'sine' : 'triangle';
        o.frequency.value = freq;
        g.gain.setValueAtTime(.06, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(.001, this.ctx.currentTime + .12);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(); o.stop(this.ctx.currentTime + .13);
      } catch (e) {}
    }
  }

  function showSplash(then) {
    const sp = el('div', { class: 'splash' }, [
      el('div', { style: { fontSize: '4.6em', textAlign: 'center' }, text: '🏢' }),
      el('h1', { text: 'OFFICE EMPIRE' }),
      el('h2', { text: 'BUSINESS TYCOON' }),
      UI.progress(100, 'gold'),
      el('div', { class: 'tag', text: 'Loading... 100%' })
    ]);
    document.getElementById('app').appendChild(sp);
    setTimeout(() => { sp.style.opacity = '0'; sp.style.transition = 'opacity .35s'; setTimeout(() => { sp.remove(); then && then(); }, 360); }, 1050);
  }

  OE.boot = function () {
    const app = new App();
    OE.app = app;
    showSplash();
    return app;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
