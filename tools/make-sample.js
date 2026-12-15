// Regenerates site/sample.js (the built-in example data) from examples/*.xlsx.
// Run: npm run sample
const fs = require('fs'), path = require('path');
const readXlsxFile = require('read-excel-file/node').default;
const root = path.join(__dirname, '..');

async function main() {
  const sheets = await readXlsxFile(path.join(root, 'examples', 'Eksempel_tilgaengelighed_januar_2027.xlsx'));
  const availability = sheets.find((sheet) => sheet.sheet === 'Januar 2027');
  const emailSheet = sheets.find((sheet) => sheet.sheet === 'Emails');
  if (!availability || !emailSheet) throw new Error('Example workbook must contain January and Emails sheets.');
  const rows = availability.data.map((row) => row.map((cell) => cell == null ? '' : cell));
  const mail = emailSheet.data.map((row) => row.map((cell) => cell == null ? '' : cell));
  // The generated workbook stores Antal Ja/Nej as formulas without cached values.
  const hdr = rows.findIndex((r) => r.includes('Dato'));
  rows.forEach((r, i) => { if (i > hdr) { const ja = r.slice(2, 10).filter((v) => v === 'Ja').length; r[10] = ja; r[11] = 8 - ja; } });
  fs.writeFileSync(path.join(root, 'site', 'sample.js'), 'window.VAGT_SAMPLE = ' + JSON.stringify({ rows, mail }) + ';\n');
  console.log('wrote site/sample.js');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
