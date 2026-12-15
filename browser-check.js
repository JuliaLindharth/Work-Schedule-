// Optional smoke test in a real browser (needs playwright): node tools/browser-check.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'site', 'index.html')); await p.waitForTimeout(300);
  const rows = await p.locator('#rows tr').count();
  await p.setInputFiles('#file', path.join(__dirname, '..', 'examples', 'Eksempel_tilgaengelighed_januar_2027.xlsx')); await p.waitForTimeout(400);
  const rows2 = await p.locator('#rows tr').count();
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dlIcs')]);
  console.log({ rows, rows2, download: dl.suggestedFilename(), errors: errs });
  await b.close();
  if (errs.length || rows !== 31 || rows2 !== 31) process.exit(1);
})();
