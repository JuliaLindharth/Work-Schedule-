// Optional smoke test in a real browser (needs playwright): node tools/browser-check.js <workbook.xlsx>
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const file = process.argv[2];
  if (!file) throw new Error('Provide the path to an .xlsx workbook.');
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'site', 'index.html')); await p.waitForTimeout(300);
  // Confirm the app starts empty, then loads and exports the supplied workbook.
  const rows = await p.locator('#rows tr').count();
  await p.setInputFiles('#file', path.resolve(file)); await p.waitForTimeout(400);
  const rows2 = await p.locator('#rows tr').count();
  const loadErr = await p.locator('#loadErr').textContent();
  if (errs.length || rows !== 0 || rows2 === 0 || loadErr) {
    console.log({ rows, rows2, loadErr, errors: errs });
    await b.close();
    process.exitCode = 1;
    return;
  }
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dlIcs')]);
  console.log({ rows, rows2, download: dl.suggestedFilename(), errors: errs });
  await b.close();
})();
