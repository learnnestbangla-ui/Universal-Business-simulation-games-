/* Office Empire — UI rendering & action-dispatch integration tests (jsdom) */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"><canvas id="world"></canvas><div id="screen-layer"></div><div id="popup-layer"></div><div id="toast-layer"></div></div></body></html>', {
  url: 'https://office-empire.local/', pretendToBeVisual: true
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.navigator = dom.window.navigator;
globalThis.localStorage = dom.window.localStorage;
globalThis.requestAnimationFrame = () => 0;

const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
    if (k === 'measureText') return () => ({ width: 20 });
    if (k === 'canvas') return { width: 400, height: 300 };
    return () => {};
  },
  set() { return true; }
});
dom.window.HTMLCanvasElement.prototype.getContext = () => ctxStub;
Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { get: () => 800 });
Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { get: () => 400 });

const FILES = [
  'js/core/utils.js', 'js/data/config.js', 'js/sim/state.js', 'js/sim/economy.js',
  'js/sim/world.js', 'js/sim/employees.js', 'js/sim/business.js', 'js/sim/progression.js',
  'js/sim/save.js', 'js/sim/engine.js', 'js/render/sprites.js', 'js/render/iso.js',
  'js/ui/components.js', 'js/ui/screens.js', 'js/ui/screens_extra.js', 'js/ui/popups.js', 'js/ui/app.js'
];
for (const f of FILES) require(path.join(ROOT, f));
const OE = globalThis;
const app = OE.boot();

test('boot creates HUD and all navigation buttons', () => {
  assert.ok(document.querySelector('.hud-top'));
  assert.ok(document.querySelector('.hud-left'));
  assert.ok(document.querySelector('.hud-right'));
  assert.equal(document.querySelectorAll('.nav-btn').length, 8);
  assert.ok(document.getElementById('minimap-canvas'));
});

test('every registered screen renders without error', () => {
  const s = OE.game.state;
  s.player.money = 900000; s.player.level = 8;
  for (const name of Object.keys(OE.screens)) {
    let nodes;
    assert.doesNotThrow(() => { nodes = OE.screens[name](s, app.ui, {}); }, 'screen ' + name);
    if (name === 'build') {
      for (const tab of ['buildings', 'construction', 'upgrade']) assert.doesNotThrow(() => OE.screens[name](s, app.ui, { tab }), name + ':' + tab);
    }
    if (name === 'rooms') {
      for (const tab of ['list', 'add', 'interior', 'furniture', 'inventory']) assert.doesNotThrow(() => OE.screens[name](s, app.ui, { tab }), name + ':' + tab);
    }
    if (name === 'employees') {
      for (const tab of ['main', 'departments', 'hire', 'training', 'performance', 'profile']) assert.doesNotThrow(() => OE.screens[name](s, app.ui, { tab }), name + ':' + tab);
    }
    if (name === 'business') {
      for (const tab of ['companies', 'projects', 'contracts', 'departments', 'reputation']) assert.doesNotThrow(() => OE.screens[name](s, app.ui, { tab }), name + ':' + tab);
    }
    if (name === 'finance') {
      for (const tab of ['overview', 'income', 'expense', 'history', 'stats']) assert.doesNotThrow(() => OE.screens[name](s, app.ui, { tab }), name + ':' + tab);
    }
    if (name === 'missions') {
      for (const tab of ['Main', 'Daily', 'Weekly', 'Business', 'Special', 'Achievements']) assert.doesNotThrow(() => OE.screens[name](s, app.ui, { tab }), name + ':' + tab);
    }
    if (name === 'shop') {
      for (const tab of ['furniture', 'gems', 'upgrades', 'inventory']) assert.doesNotThrow(() => OE.screens[name](s, app.ui, { tab }), name + ':' + tab);
    }
  }
});

test('every registered popup renders without error', () => {
  const s = OE.game.state;
  const data = {
    levelUp: { level: 4 }, projectCompleted: { project: { name: 'App', client: 'Acme', xp: 50 }, payout: 5000 },
    achievement: OE.config.ACHIEVEMENTS[0], missionClaimed: OE.config.MISSIONS[0],
    offline: { seconds: 3600, amount: 12000 }, construction: { building: s.world.buildings[0] },
    spinResult: { label: '$5,000' }, event: OE.config.EVENTS[0],
    buildingInfo: s.world.buildings[0].id, assignStaff: s.rooms[0].id,
    projectAssign: 'prj_x', purchase: { name: 'Desk', cost: 1200 },
    trainingCompleted: { employee: s.employees[0], course: OE.config.TRAININGS[0] },
    confirm: { title: 'Test', text: 'Sure?', act: 'closePopup' }
  };
  for (const name of Object.keys(OE.popups)) {
    assert.doesNotThrow(() => OE.popups[name](s, data[name]), 'popup ' + name);
  }
});

test('screen navigation through dispatch works', () => {
  const routes = ['build', 'rooms', 'employees', 'business', 'finance', 'missions', 'settings', 'more', 'research', 'shop', 'cityMap', 'blueprint', 'spin', 'piggy', 'messageBoard', 'managerOffice', 'powerRoom', 'companyOverview', 'employeeOverview', 'statistics', 'dailyTasks', 'contracts', 'notifications', 'events', 'emobile', 'gems'];
  for (const r of routes) {
    assert.doesNotThrow(() => app.dispatch('openScreen:' + r, ''), 'route ' + r);
    assert.equal(app.ui.screen, r);
    assert.ok(document.querySelector('#screen-layer .oe-panel'), 'rendered panel for ' + r);
  }
  app.dispatch('closeScreen', '');
  assert.equal(app.ui.screen, null);
});

test('real gameplay actions through dispatcher change state', () => {
  const s = OE.game.state;
  s.player.money = 500000; s.player.level = 5;
  const m0 = s.player.money;
  app.dispatch('buyFurniture', 'plant');
  assert.ok(s.player.money < m0);
  assert.ok(s.inventory.plant >= 1);
  app.dispatch('pickBuilding', 'small_office');
  assert.equal(s.world.placement.type, 'small_office');
  app.dispatch('manualSave', '');
  assert.equal(OE.save.hasSlot(s.settings.saveSlot), true);
});

test('all data-act attributes used in screens/popups are handled by dispatcher', () => {
  const fs = require('node:fs');
  const src = ['js/ui/components.js', 'js/ui/screens.js', 'js/ui/screens_extra.js', 'js/ui/popups.js', 'js/ui/app.js']
    .map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const dispatcher = fs.readFileSync(path.join(ROOT, 'js/ui/app.js'), 'utf8');
  const acts = new Set();
  // literal data-act values
  for (const m of src.matchAll(/'data-act'\s*:\s*'([^']+)'/g)) acts.add(m[1]);
  for (const m of src.matchAll(/data-act="([^"]+)"/g)) acts.add(m[1]);
  // btn('label','act' ...) calls
  for (const m of src.matchAll(/\bbtn\([^,]+,\s*'([^']+)'/g)) acts.add(m[1]);
  const prefixes = ['openScreen', 'openPopup', 'openFeature', 'screenTab', 'district'];
  const handled = new Set();
  for (const m of dispatcher.matchAll(/case '([^']+)':/g)) handled.add(m[1]);
  const unhandled = [];
  for (const a of acts) {
    const base = a.split(':')[0];
    if (handled.has(a) || handled.has(base) || prefixes.includes(base)) continue;
    unhandled.push(a);
  }
  assert.deepEqual(unhandled, [], 'Unhandled actions: ' + unhandled.join(', '));
});
