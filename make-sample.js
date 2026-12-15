// Regenerates site/sample.js (the built-in example data) from examples/*.xlsx.
// Run: npm run sample
const fs = require('fs'), path = require('path'), XLSX = require('xlsx');
const root = path.join(__dirname, '..');
const wb = XLSX.readFile(path.join(root, 'examples', 'Eksempel_tilgaengelighed_januar_2027.xlsx'));
const rows = XLSX.utils.sheet_to_json(wb.Sheets['Januar 2027'], { header: 1, defval: '' });
const mail = XLSX.utils.sheet_to_json(wb.Sheets['Emails'], { header: 1, defval: '' });
// the generated workbook stores Antal Ja/Nej as formulas without cached values: fill them in
const hdr = rows.findIndex((r) => r.includes('Dato'));
rows.forEach((r, i) => { if (i > hdr) { const ja = r.slice(2, 10).filter((v) => v === 'Ja').length; r[10] = ja; r[11] = 8 - ja; } });
fs.writeFileSync(path.join(root, 'site', 'sample.js'), 'window.VAGT_SAMPLE = ' + JSON.stringify({ rows, mail }) + ';\n');
console.log('wrote site/sample.js');
