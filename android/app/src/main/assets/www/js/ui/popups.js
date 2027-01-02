/* Office Empire — Modal popups, dialogs & celebration overlays */
(function (OE) {
  'use strict';
  const C = OE.config, U = OE.util, E = OE.economy, W = OE.world, P = OE.progression,
    SAVE = OE.save, B = OE.business, UI = OE.ui, el = UI.el, btn = UI.btn;
  const POPUPS = OE.popups = OE.popups || {};

  function box(title, content, opts) {
    opts = opts || {};
    return el('div', { class: 'popup-backdrop', 'data-backdrop': '1' },
      UI.panel(title, content, {
        cls: 'popup-panel ' + (opts.cls || '') + (opts.pop ? ' pop' : ''),
        ribbon: opts.ribbon || '', closeAct: opts.noClose ? false : 'closePopup', pop: true,
        footer: opts.footer || null
      }));
  }
  function actions(list) { return el('div', { class: 'popup-actions' }, list); }
  function celebrate(icon, heading, text, reward) {
    return el('div', { class: 'celebrate' }, [
      el('div', { class: 'big-ic', text: icon }), el('h3', { text: heading }),
      el('div', { text: text }), reward ? UI.rewardChips(reward) : null
    ]);
  }

  POPUPS.pause = function (s) {
    return box('Pause Game', el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card dark', style: { textAlign: 'center' }, html: '<div style="font-size:2.6em;font-weight:900">' + U.fmtDuration(s.clock.elapsed) + '</div><div class="oe-sub">Game time played</div>' }),
      actions([
        btn('▶ Resume', 'resumeGame', 'green'), btn('💾 Save Game', 'manualSave', ''),
        btn('⚙️ Settings', 'openScreen:settings', ''), btn('🚪 Exit', 'openPopup:exit', 'red')
      ])
    ]), { cls: 'small' });
  };
  POPUPS.saveSlots = function (s) {
    const slots = SAVE.listSlots();
    return box('Save / Load Game', el('div', { class: 'oe-col' }, slots.map(sl => el('div', { class: 'oe-card' }, [
      el('div', { class: 'oe-row between' }, [
        el('b', { text: '💾 Slot ' + sl.slot + (sl.slot === s.settings.saveSlot ? ' (Active)' : '') }),
        el('span', { class: 'oe-sub', text: sl.exists ? 'Lv.' + sl.level + ' • ' + U.fmtMoney(sl.money) : 'Empty' })
      ]),
      el('div', { class: 'oe-sub', text: sl.savedAt ? 'Saved ' + new Date(sl.savedAt).toLocaleString() : 'No data' }),
      el('div', { class: 'oe-row', style: { marginTop: '.3em' } }, [
        btn('Save Here', 'saveToSlot', 'green sm', sl.slot),
        btn('Load', 'loadFromSlot', 'sm', sl.slot),
        sl.exists ? btn('Delete', 'deleteSlot', 'red sm', sl.slot) : null
      ])
    ]))), { cls: 'small' });
  };
  POPUPS.exit = function (s) {
    return box('Exit Game?', el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card', style: { textAlign: 'center' }, text: 'Your progress will be saved automatically before exiting. You can continue anytime offline.' }),
      actions([btn('Cancel', 'closePopup', ''), btn('Exit', 'confirmExit', 'red')])
    ]), { cls: 'small', ribbon: 'red' });
  };
  POPUPS.levelUp = function (s, data) {
    const lv = (data && data.level) || s.player.level;
    return box('Level Up!', el('div', null, [
      celebrate('👑', 'Level Up!', 'You reached Player Level ' + lv + '!', { money: 10000 + lv * 500, gems: 25, xp: 0 }),
      actions([btn('Awesome!', 'closePopup', 'green')])
    ]), { cls: 'small', ribbon: 'gold', noClose: true });
  };
  POPUPS.projectCompleted = function (s, data) {
    const p = (data && data.project) || s.projects.filter(x => x.status === 'completed').slice(-1)[0];
    const payout = (data && data.payout) || (p ? p.reward : 0);
    return box('Project Completed', el('div', null, [
      celebrate('🏆', 'Project Completed!', (p ? p.name + ' for ' + p.client : 'Your contract') + ' was delivered successfully.', { money: payout, xp: p ? p.xp : 0 }),
      actions([btn('Continue', 'closePopup', 'green')])
    ]), { cls: 'small', noClose: true });
  };
  POPUPS.newCompany = function (s, data) {
    const co = (data && data.company) || B.activeCompany(s);
    return box('New Company Unlocked', el('div', null, [
      celebrate('🏙️', 'New Company Unlocked!', co.icon + ' ' + co.name + ' — ' + co.typeName + ' is now open for business.'),
      actions([btn('Start', 'closePopup', 'green'), btn('Manage', 'openScreen:business', '')])
    ]), { cls: 'small' });
  };
  POPUPS.achievement = function (s, data) {
    const a = data || C.ACHIEVEMENTS[0];
    return box('Achievement Unlocked', el('div', null, [
      celebrate(a.icon, 'Achievement Unlocked!', a.name + ' — ' + a.desc, a.reward),
      actions([btn('Claim Reward', 'closePopup', 'green')])
    ]), { cls: 'small', ribbon: 'gold', noClose: true });
  };
  POPUPS.missionClaimed = function (s, data) {
    const m = data || C.MISSIONS[0];
    return box('Reward Popup', el('div', null, [
      celebrate('🎁', 'Mission Complete!', m.title, m.reward),
      actions([btn('OK', 'closePopup', 'green')])
    ]), { cls: 'small', noClose: true });
  };
  POPUPS.reward = function (s, data) {
    const d = data || { title: 'Reward!', text: 'You received a bonus!', reward: { money: 5000, gems: 10 } };
    return box('Reward', el('div', null, [
      celebrate('🎁', d.title || 'Reward!', d.text || '', d.reward),
      actions([btn('OK', 'closePopup', 'green')])
    ]), { cls: 'small' });
  };
  POPUPS.offline = function (s, data) {
    const d = data || { seconds: 3600, amount: 1000 };
    return box('Offline Earnings', el('div', null, [
      celebrate('⏰', 'Welcome Back!', 'You were away for ' + U.fmtDuration(d.seconds) + '. Your offices earned:', { money: d.amount }),
      actions([btn('Collect', 'closePopup', 'green')])
    ]), { cls: 'small', noClose: true });
  };
  POPUPS.construction = function (s, data) {
    const b = (data && data.building) || s.world.buildings.find(x => !x.built) || s.world.buildings[0];
    const def = C.BUILDINGS.find(x => x.id === (b ? b.type : 'starter'));
    return box('Construction Progress', el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card dark', style: { textAlign: 'center' } }, [
        el('div', { style: { fontSize: '2.6em' }, text: '🏗️' }),
        el('b', { text: (def || {}).name || 'Office' }),
        el('div', { class: 'oe-sub', text: b && b.built ? 'Completed! A new Office Room is ready.' : 'Time remaining: ' + U.fmtDuration((b ? b.constructionEnds : 0) - s.clock.elapsed) })
      ]),
      actions([btn('OK', 'closePopup', 'green'), b && !b.built ? btn('Finish (20 💎)', 'finishConstruction', 'gold', b.id) : null])
    ]), { cls: 'small' });
  };
  POPUPS.spinResult = function (s, data) {
    const r = data || { label: 'Bonus' };
    return box('Lucky Spin', el('div', null, [
      celebrate('🎡', 'You Won!', r.label + ' has been added to your account.'),
      actions([btn('Spin Again', 'doSpin', 'gold', 'wheel'), btn('Close', 'closePopup', '')])
    ]), { cls: 'small', noClose: true });
  };
  POPUPS.event = function (s, data) {
    const ev = data || C.EVENTS[0];
    const choices = [];
    if (ev.id === 'angel') choices.push(btn('Accept Investment', 'resolveEvent', 'green', 'accept'));
    else if (ev.id === 'equipment') { choices.push(btn('Pay for Repairs', 'resolveEvent', 'green', 'repair')); choices.push(btn('Delay Repairs', 'resolveEvent', 'red', 'delay')); }
    else if (ev.id === 'resign') { choices.push(btn('Give Retention Bonus', 'resolveEvent', 'green', 'bonus')); choices.push(btn('Let Them Go', 'resolveEvent', 'red', 'letgo')); }
    else if (ev.id === 'market') { choices.push(btn('Invest in Campaign', 'resolveEvent', 'green', 'invest')); choices.push(btn('Ride the Wave', 'resolveEvent', '', 'ride')); }
    else if (ev.id === 'contract') { choices.push(btn('Accept Contract', 'resolveEvent', 'green', 'accept')); choices.push(btn('Decline', 'resolveEvent', 'red', 'decline')); }
    else { choices.push(btn('Defend with Marketing', 'resolveEvent', 'green', 'marketing')); choices.push(btn('Ignore', 'resolveEvent', 'red', 'ignore')); }
    return box(ev.title, el('div', { class: 'oe-col' }, [
      el('div', { style: { fontSize: '3em', textAlign: 'center' }, text: ev.icon }),
      el('div', { class: 'oe-card', style: { textAlign: 'center' }, text: ev.desc }),
      actions(choices)
    ]), { cls: 'small', ribbon: ev.positive ? 'gold' : 'red', noClose: true });
  };
  POPUPS.buildingInfo = function (s, data) {
    const b = s.world.buildings.find(x => x.id === data);
    if (!b) return null;
    const def = C.BUILDINGS.find(x => x.id === b.type);
    return box('Building Information', el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card dark' }, [
        el('b', { text: '🏢 ' + b.name + '  Lv.' + b.level }),
        el('div', { class: 'oe-sub', text: def.desc }),
        el('div', { class: 'oe-sub', text: 'Floors: ' + b.floors + ' • Rooms: ' + b.rooms.length + ' • Condition: ' + Math.round(b.condition) + '%' }),
        el('div', { class: 'oe-sub', text: 'Upkeep: ' + U.fmtMoney(def.upkeep) + '/day • Status: ' + (b.built ? 'Operational' : 'Under Construction') })
      ]),
      actions([btn('Upgrade ' + U.fmtMoney(W.buildingUpgradeCost(s, b)), 'upgradeBuilding', 'green', b.id), btn('Close', 'closePopup', '')])
    ]), { cls: 'small' });
  };
  POPUPS.assignStaff = function (s, data) {
    const r = s.rooms.find(x => x.id === data);
    if (!r) return null;
    return box('Assign Staff — ' + r.name, el('div', { class: 'oe-col' },
      s.employees.filter(e => e.status === 'active').map(e => el('div', { class: 'oe-row between', style: { padding: '.3em 0' } }, [
        el('span', { text: e.name + ' (' + e.professionName + ')' }),
        btn(e.roomId === r.id ? '✓ Assigned' : 'Assign', 'assignRoomTo', e.roomId === r.id ? 'green xs' : 'xs', e.id + '|' + r.id)
      ]))), { cls: 'small' });
  };
  POPUPS.projectAssign = function (s, data) {
    const p = s.projects.find(x => x.id === data);
    if (!p) return null;
    return box('Project Team — ' + p.name, el('div', { class: 'oe-col' },
      s.employees.filter(e => e.status === 'active' && e.companyId === p.companyId).map(e => el('div', { class: 'oe-row between', style: { padding: '.3em 0' } }, [
        el('span', { text: e.name + ' (' + e.professionName + ', Prod ' + Math.round(e.productivity) + '%)' }),
        btn(p.assigned.includes(e.id) ? '✓ Assigned' : 'Add', 'toggleProjectEmp', p.assigned.includes(e.id) ? 'green xs' : 'xs', p.id + '|' + e.id)
      ]))), { cls: 'small' });
  };
  POPUPS.purchase = function (s, data) {
    const d = data || {};
    return box('Purchase Complete', el('div', null, [
      celebrate('🛍️', 'Purchase Successful!', (d.name || 'Item') + (d.qty ? ' x' + d.qty : '') + ' was added to your inventory.', { money: -(d.cost || 0) }),
      actions([btn('OK', 'closePopup', 'green')])
    ]), { cls: 'small', noClose: true });
  };
  POPUPS.trainingCompleted = function (s, data) {
    const d = data || {};
    return box('Training Completed', el('div', null, [
      celebrate('🎓', 'Training Completed!', (d.employee ? d.employee.name : 'Employee') + ' mastered ' + (d.course ? d.course.name : 'a new skill') + '.', { xp: 45 }),
      actions([btn('Great!', 'closePopup', 'green')])
    ]), { cls: 'small', noClose: true });
  };
  POPUPS.confirm = function (s, data) {
    const d = data || { title: 'Confirm', text: 'Are you sure?', act: 'closePopup' };
    return box(d.title, el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card', text: d.text }),
      actions([btn('Cancel', 'closePopup', ''), btn('Confirm', d.act, 'red', d.arg)])
    ]), { cls: 'small' });
  };
  POPUPS.advisor = function (s) {
    const advisors = [
      { name: 'Sophia', lines: ['Your business is growing! Keep it up!', 'A happy team builds a stronger empire.', 'Consider upgrading your desks for more revenue.', 'New contracts are waiting in the Business tab.'] },
      { name: 'Marcus', lines: ['Diversify into new company sectors!', 'Research unlocks powerful long-term bonuses.', 'Keep your energy high to claim rewards.'] }
    ];
    const a = advisors[s.player.advisorIndex % advisors.length];
    const line = a.lines[Math.floor(s.clock.elapsed / 20) % a.lines.length];
    return box('Advisor — ' + a.name, el('div', { class: 'oe-col' }, [
      el('div', { class: 'oe-card dark', style: { textAlign: 'center' } }, [
        el('div', { style: { fontSize: '3em' }, text: s.player.advisorIndex % 2 ? '🧑‍💼' : '👩‍💼' }),
        el('div', { class: 'oe-title', text: a.name }),
        el('div', { text: '“' + line + '”' })
      ]),
      actions([btn('Next Advisor', 'nextAdvisor', ''), btn('OK', 'closePopup', 'green')])
    ]), { cls: 'small' });
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
