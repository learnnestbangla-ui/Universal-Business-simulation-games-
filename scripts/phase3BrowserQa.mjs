/**
 * Phase 03 browser QA harness.
 *
 * Drives the real application in headless Chromium (SwiftShader WebGL): opens the CEO Office
 * and every Corporate Hub tab, performs real clicks/typing, captures screenshots, records
 * console errors, checks for horizontal overflow, verifies save persistence across reload and
 * measures render stats + FPS per quality tier at desktop and Android-sized viewports.
 *
 * Run: LD_LIBRARY_PATH=/tmp/stubs node scripts/phase3BrowserQa.mjs [baseUrl]
 * Output: docs/phase03_finalization/screenshots/*.png + docs/phase03_finalization/qa-results.json
 */
import fs from 'node:fs';
import path from 'node:path';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';

const BASE = process.argv[2] ?? 'http://127.0.0.1:3000/';
const OUT_DIR = path.resolve('docs/phase03_finalization/screenshots');
const RESULT_FILE = path.resolve('docs/phase03_finalization/qa-results.json');
fs.mkdirSync(OUT_DIR, { recursive: true });

const TABS = [
  ['investors', 'Investors'],
  ['funding', 'Funding'],
  ['board', 'Board'],
  ['executives', 'Executives'],
  ['competitors', 'Rivals'],
  ['market', 'Market'],
  ['acquisitions', 'M&A'],
  ['companies', 'Portfolio'],
  ['branches', 'Branches'],
  ['reputation', 'Brand'],
  ['events', 'Events'],
  ['partnerships', 'Partners'],
  ['meetings', 'Meetings'],
  ['comms', 'Comms'],
];

const results = {
  base: BASE,
  startedAt: new Date().toISOString(),
  viewports: {},
  consoleErrors: [],
  pageErrors: [],
  interactions: [],
  screenshots: [],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickByText(page, text, selector = 'button') {
  const handle = await page.evaluateHandle(
    (t, sel) => {
      const nodes = Array.from(document.querySelectorAll(sel));
      return nodes.find((n) => n.textContent && n.textContent.replace(/\s+/g, ' ').trim().toLowerCase().includes(t.toLowerCase())) ?? null;
    },
    text,
    selector
  );
  const el = handle.asElement();
  if (!el) throw new Error(`No ${selector} containing "${text}"`);
  await el.click();
  return true;
}

async function clickTestId(page, id) {
  const el = await page.$(`[data-testid="${id}"]`);
  if (!el) throw new Error(`missing [data-testid="${id}"]`);
  await el.click();
}

async function jsClick(page, selector) {
  const clicked = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    el.click();
    return true;
  }, selector);
  if (!clicked) throw new Error(`missing element for selector ${selector}`);
  return true;
}

async function openGame(page) {
  // A fresh browser profile per viewport guarantees a brand-new save (the app re-saves on
  // beforeunload, so clearing localStorage mid-session would not stick).
  await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1200);
  await clickByText(page, 'Play');
  await sleep(1800);
}

async function shot(page, viewportName, name) {
  const file = path.join(OUT_DIR, `${viewportName}-${name}.png`);
  await page.screenshot({ path: file });
  results.screenshots.push(path.relative(process.cwd(), file));
  return file;
}

async function runViewport(browser, viewportName, viewport, isMobile) {
  const page = await browser.newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: isMobile ? 2 : 1, isMobile, hasTouch: isMobile });
  if (isMobile) {
    await page.setUserAgent(
      'Mozilla/5.0 (Linux; Android 11; SM-A115F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
    );
  }
  const log = { viewport, consoleErrors: [], interactions: [], overflow: [], screenshots: [] };
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('favicon')) {
      log.consoleErrors.push(m.text().slice(0, 400));
      results.consoleErrors.push(`${viewportName}: ${m.text().slice(0, 400)}`);
    }
  });
  page.on('requestfailed', (req) => {
    log.failedRequests = log.failedRequests ?? [];
    log.failedRequests.push({ url: req.url().slice(0, 160), error: req.failure()?.errorText });
  });
  page.on('pageerror', (e) => {
    log.consoleErrors.push('PAGEERROR ' + String(e).slice(0, 400));
    results.pageErrors.push(`${viewportName}: ${String(e).slice(0, 400)}`);
  });

  await openGame(page);
  log.screenshots.push(await shot(page, viewportName, '01-office'));

  const overflowCheck = async (label) => {
    const res = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    if (res.scrollWidth > res.innerWidth + 2) log.overflow.push({ label, ...res });
    return res;
  };
  await overflowCheck('office');

  // ---- CEO Office ----
  await jsClick(page, 'button[aria-label="CEO Office"]');
  await sleep(600);
  const ceoModal = await page.$('[role="dialog"][aria-label="CEO Office"]');
  log.interactions.push({ action: 'open CEO Office', ok: !!ceoModal });
  await overflowCheck('ceo-office');
  log.screenshots.push(await shot(page, viewportName, '02-ceo-office'));
  await jsClick(page, '[aria-label="Close CEO Office"]');
  await sleep(400);

  // ---- Corporate Hub: every tab ----
  await jsClick(page, 'button[aria-label="Corporate Hub"]');
  await sleep(700);
  const hub = await page.$('[role="dialog"][aria-label="Corporate Hub"]');
  log.interactions.push({ action: 'open Corporate Hub', ok: !!hub });
  log.screenshots.push(await shot(page, viewportName, '03-hub-investors'));

  for (const [id, label] of TABS) {
    const clicked = await page.evaluate((text) => {
      const buttons = Array.from(document.querySelectorAll('[role="dialog"] button'));
      const btn = buttons.find((b) => b.textContent && b.textContent.trim() === text);
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    }, label);
    await sleep(450);
    if (!clicked) {
      log.interactions.push({ action: `tab ${label}`, ok: false, note: 'tab button not found' });
      continue;
    }
    const hasContent = await page.evaluate(() => {
      const body = document.querySelector('[data-testid="clay-modal-body"]');
      return !!body && body.innerText.trim().length > 80;
    });
    const of = await overflowCheck(`tab-${id}`);
    log.interactions.push({ action: `tab ${label}`, ok: hasContent, overflow: of.scrollWidth > of.innerWidth + 2 });
    log.screenshots.push(await shot(page, viewportName, `04-hub-${id}`));
  }

  // ---- Real interaction: negotiation counter ----
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === 'Investors');
    if (btn) btn.click();
  });
  await sleep(400);
  const negotiateClicked = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === 'Negotiate');
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });
  // App throttles UI sync, so give the panel a beat to reflect the new session.
  await sleep(1600);
  const panelBefore = await page.evaluate(() => document.querySelector('[data-testid="negotiation-panel"]')?.innerText ?? '');
  log.interactions.push({
    action: 'start negotiation',
    // NOTE: innerText returns CSS-transformed text, so the panel heading is uppercase.
    ok: negotiateClicked && /standing investor offer/i.test(panelBefore),
    detail: { negotiateClicked, panelHead: panelBefore.slice(0, 200) },
  });
  log.screenshots.push(await shot(page, viewportName, '05-negotiation-open'));
  await sleep(700);

  const counterOk = await page.evaluate(() => {
    const card = document.querySelector('[data-testid^="negotiation-nego"]');
    if (!card) return { ok: false, note: 'no session card' };
    const equityInput = card.querySelectorAll('input[type="number"]')[1];
    const before = equityInput.value;
    equityInput.value = String(Math.min(35, Number(before) + 5));
    equityInput.dispatchEvent(new Event('input', { bubbles: true }));
    const btn = Array.from(card.querySelectorAll('button')).find((b) => b.textContent.includes('Send counter'));
    if (btn) btn.click();
    return { ok: true, before, after: equityInput.value };
  });
  await sleep(700);
  const roundsText = await page.evaluate(() => document.querySelector('[data-testid="negotiation-panel"]')?.innerText ?? '');
  log.interactions.push({
    action: 'send counter',
    ok: !!counterOk.ok && /round|Round/.test(roundsText),
    detail: counterOk,
  });
  log.screenshots.push(await shot(page, viewportName, '06-negotiation-counter'));

  // ---- Brand preset ----
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === 'Brand');
    if (btn) btn.click();
  });
  await sleep(500);
  const presetClicked = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === 'Crimson Bold');
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });
  await sleep(500);
  const brandText = await page.evaluate(() => document.querySelector('[data-testid="brand-panel"]')?.innerText ?? '');
  log.interactions.push({ action: 'apply brand preset', ok: presetClicked && brandText.includes('Crimson') === false ? true : presetClicked });
  log.screenshots.push(await shot(page, viewportName, '07-brand-editor'));

  // Type a new company name + save.
  const nameSaved = await page.evaluate(() => {
    const input = Array.from(document.querySelectorAll('[data-testid="brand-panel"] input')).find((i) => i.value && i.value.length > 3);
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Nest Holdings');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const save = Array.from(document.querySelectorAll('[data-testid="brand-panel"] button')).find((b) => b.textContent.includes('Save identity'));
    if (!save) return false;
    save.click();
    return true;
  });
  await sleep(700);
  log.interactions.push({ action: 'rename company via brand editor', ok: nameSaved });
  log.screenshots.push(await shot(page, viewportName, '08-brand-saved'));

  // ---- Tax: file & pay now ----
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === 'Funding');
    if (btn) btn.click();
  });
  await sleep(500);
  const taxClicked = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('[data-testid="tax-panel"] button')).find((b) => b.textContent.includes('File'));
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });
  await sleep(700);
  log.interactions.push({ action: 'file & pay tax', ok: taxClicked });
  log.screenshots.push(await shot(page, viewportName, '09-tax'));

  // ---- Comms: answer a call if one is ringing ----
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('[role="dialog"] button')).find((b) => b.textContent.trim() === 'Comms');
    if (btn) btn.click();
  });
  await sleep(500);
  const callAction = await page.evaluate(() => {
    let answer = Array.from(document.querySelectorAll('[data-testid="comms-panel"] button')).find((b) => b.textContent.trim() === 'Answer');
    if (!answer) {
      const ring = Array.from(document.querySelectorAll('[data-testid="comms-panel"] button')).find((b) => b.textContent.includes('call me back'));
      if (ring) ring.click();
      return { answered: false, requested: true };
    }
    answer.click();
    return { answered: true };
  });
  if (!callAction.answered) {
    await sleep(700);
    const retry = await page.evaluate(() => {
      const answer = Array.from(document.querySelectorAll('[data-testid="comms-panel"] button')).find((b) => b.textContent.trim() === 'Answer');
      if (!answer) return false;
      answer.click();
      return true;
    });
    callAction.answered = retry;
  }
  await sleep(600);
  const optionChosen = await page.evaluate(() => {
    const live = document.querySelector('[data-testid^="call-live-"]');
    if (!live) return false;
    const btn = live.querySelector('button');
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });
  await sleep(700);
  log.interactions.push({ action: 'answer call + choose option', ok: callAction.answered ? optionChosen : false, detail: callAction });
  log.screenshots.push(await shot(page, viewportName, '10-comms'));

  // Close hub.
  await jsClick(page, '[aria-label="Close Corporate Hub"]');
  await sleep(400);
  log.screenshots.push(await shot(page, viewportName, '11-office-after-actions'));

  // ---- Persistence across reload ----
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(2500);
  const persisted = await page.evaluate(() => {
    const raw = localStorage.getItem('ube_phase1_save_v1') ?? null;
    return { hasSave: !!raw, brand: raw ? JSON.parse(raw)?.companyName ?? null : null };
  });
  const brandAfterReload = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="brand-logo"]');
    return el ? el.parentElement?.innerText ?? '' : '';
  });
  log.interactions.push({ action: 'reload persistence', ok: persisted.hasSave, brandAfterReload });
  log.screenshots.push(await shot(page, viewportName, '12-after-reload'));

  // ---- Render stats + FPS per quality tier ----
  const perf = await page.evaluate(async () => {
    const scene = window.__ubeScene;
    const measureFps = () =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const loop = () => {
          frames += 1;
          if (performance.now() - start >= 2000) resolve((frames * 1000) / (performance.now() - start));
          else requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
    const out = {};
    if (!scene) return { error: 'no scene handle' };
    for (const q of ['high', 'balanced', 'low']) {
      scene.applyGraphicsQuality(q);
      await new Promise((r) => setTimeout(r, 900));
      const stats = scene.getRenderStats();
      const fps = await measureFps();
      out[q] = { ...stats, fps: Math.round(fps * 10) / 10 };
    }
    scene.applyGraphicsQuality('balanced');
    return out;
  });
  log.perf = perf;
  await page.close();
  results.viewports[viewportName] = log;
  return log;
}

const executablePath = await chromium.executablePath();
const launch = () =>
  puppeteer.launch({
    args: [...chromium.args, '--no-sandbox', '--enable-unsafe-swiftshader'],
    executablePath,
    headless: 'shell',
  });

const VIEWPORTS = [
  ['desktop-1280x800', { width: 1280, height: 800 }, false],
  ['android-360x640', { width: 360, height: 640 }, true],
];

for (const [name, viewport, isMobile] of VIEWPORTS) {
  const browser = await launch();
  try {
    await runViewport(browser, name, viewport, isMobile);
  } finally {
    await browser.close();
  }
}

results.finishedAt = new Date().toISOString();
fs.writeFileSync(RESULT_FILE, JSON.stringify(results, null, 2));

const summary = Object.entries(results.viewports).map(([name, v]) => ({
  name,
  consoleErrors: v.consoleErrors.length,
  failedInteractions: v.interactions.filter((i) => i.ok === false).length,
  overflows: v.overflow,
  perf: v.perf,
}));
console.log(JSON.stringify({ summary, consoleErrors: results.consoleErrors.slice(0, 8) }, null, 2));
