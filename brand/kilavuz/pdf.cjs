// Kılavuz PDF'i: node brand/kilavuz/pdf.cjs [sayfa-png-klasoru]
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const kok = __dirname;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  await p.goto('file://' + path.join(kok, 'musved-logo-kilavuzu.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: path.join(kok, 'musved-logo-kilavuzu.pdf'), preferCSSPageSize: true, printBackground: true });
  if (process.argv[2]) {
    const s = await p.$$('section.sayfa');
    for (let i = 0; i < s.length; i++) {
      await s[i].screenshot({ path: path.join(process.argv[2], `sayfa-${String(i + 1).padStart(2, '0')}.png`) });
    }
  }
  await b.close();
})();
