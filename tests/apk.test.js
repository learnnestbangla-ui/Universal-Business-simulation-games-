/* Office Empire — APK integrity, offline manifest & bundled-game launch verification */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const APK = path.join(ROOT, 'OfficeEmpire.apk');
const BT = process.env.ANDROID_BUILD_TOOLS || '/tmp/oe-tools/bt34/android-14';
process.env.PATH = (process.env.JAVA_HOME ? process.env.JAVA_HOME + '/bin:' : '/tmp/oe-tools/jdk/bin:') + process.env.PATH;

test('APK exists, is signed, aligned and structurally valid', () => {
  assert.ok(fs.existsSync(APK), 'OfficeEmpire.apk must exist');
  const size = fs.statSync(APK).size;
  assert.ok(size > 50000, 'APK must contain the full game, not an empty shell');
  const verify = execFileSync(path.join(BT, 'apksigner'), ['verify', '--verbose', APK], { encoding: 'utf8' });
  assert.match(verify, /Verifies/);
  assert.match(verify, /v1 scheme \(JAR signing\): true/);
  assert.match(verify, /v2 scheme \(APK Signature Scheme v2\): true/);
  execFileSync(path.join(BT, 'zipalign'), ['-c', '-p', '4', APK]);
  const badging = execFileSync(path.join(BT, 'aapt2'), ['dump', 'badging', APK], { encoding: 'utf8' });
  assert.match(badging, /name='com\.officeempire\.game'/);
  assert.match(badging, /launchable-activity: name='com\.officeempire\.game\.MainActivity'/);
  assert.match(badging, /sdkVersion:'21'/);
  assert.match(badging, /targetSdkVersion:'34'/);
  assert.doesNotMatch(badging, /uses-permission/, 'APK must request zero permissions (fully offline)');
});

test('APK bundles byte-identical complete game assets', () => {
  const tmp = '/tmp/oe-apk-verify';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  execFileSync('unzip', ['-q', APK, 'assets/www/*', '-d', tmp]);
  const packedDir = path.join(tmp, 'assets/www');
  function walk(dir, rel = '') {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
      const r = rel ? rel + '/' + e.name : e.name;
      return e.isDirectory() ? walk(path.join(dir, e.name), r) : [r];
    });
  }
  const expected = walk(path.join(ROOT, 'android/app/src/main/assets/www'));
  assert.ok(expected.length >= 23);
  for (const f of expected) {
    const a = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/www', f));
    const b = fs.readFileSync(path.join(packedDir, f));
    assert.deepEqual(b, a, 'Mismatch in ' + f);
  }
  // Verify every script referenced in index.html is present
  const html = fs.readFileSync(path.join(packedDir, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.equal(scripts.length, 17);
  for (const src of scripts) assert.ok(fs.existsSync(path.join(packedDir, src)), src);
});

test('bundled APK game boots and plays essential systems (launch simulation)', () => {
  const dir = '/tmp/oe-apk-verify/assets/www';
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => path.join(dir, m[1]));
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"><canvas id="world"></canvas><div id="screen-layer"></div><div id="popup-layer"></div><div id="toast-layer"></div></div></body></html>', {
    url: 'https://office-empire.local/', pretendToBeVisual: true, runScripts: 'outside-only'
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
    }, set() { return true; }
  });
  dom.window.HTMLCanvasElement.prototype.getContext = () => ctxStub;
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { get: () => 800 });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { get: () => 400 });
  globalThis.OE = undefined;
  const vm = require('node:vm');
  for (const file of scripts) {
    vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
  }
  const OE = globalThis.OE;
  assert.ok(OE && OE.boot, 'APK bundle exposes game boot');
  const app = OE.boot();
  assert.ok(document.querySelector('.hud-top'));
  assert.equal(document.querySelectorAll('.nav-btn').length, 8);

  const s = OE.game.state;
  s.player.money = 300000; s.player.level = 5;
  // Build
  app.dispatch('pickBuilding', 'small_office');
  assert.equal(s.world.placement.type, 'small_office');
  const res = OE.world.startConstruction(s, 'small_office', 9, 3, true);
  assert.equal(res.ok, true);
  // Room + furniture
  const room = OE.world.addRoom(s, res.building.id, 'office');
  assert.equal(room.ok, true);
  assert.equal(OE.world.buyFurniture(s, 'plant').ok, true);
  assert.equal(OE.world.placeFurniture(s, room.room.id, 'plant', 7, 5, 0).ok, true);
  // Employee + training
  const cand = OE.employees.candidates(s)[0];
  assert.equal(OE.employees.hire(s, cand.id).ok, true);
  // Project + offline simulation
  const offer = OE.business.offers(s)[0];
  assert.equal(OE.business.acceptProject(s, offer).ok, true);
  OE.game.advance(300);
  assert.ok(s.player.totalEarned > 0);
  assert.equal(OE.save.save(s, { backup: true }).ok, true);
  const loaded = OE.save.loadGame(s.settings.saveSlot);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.player.level, s.player.level);
  dom.window.close();
});
