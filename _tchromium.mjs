import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const p = await chromium.executablePath();
console.log('path', p);
const browser = await puppeteer.launch({ args: [...chromium.args, '--no-sandbox'], executablePath: p, headless: 'shell' });
const page = await browser.newPage();
await page.setContent('<h1>hello</h1>');
console.log('title', await page.evaluate(() => document.body.innerText));
await browser.close();
