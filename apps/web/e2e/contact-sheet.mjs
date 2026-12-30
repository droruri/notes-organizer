// Tiles screenshots into one labelled PNG, so a visual check opens one image instead of one per
// theme / direction. Wide shots are halved, two per row; phone shots go four per row.
//
//   pnpm --filter @notes/web exec node e2e/contact-sheet.mjs <out.png> <shot.png> <shot.png> …
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { chromium } from '@playwright/test';

const [out, ...shots] = process.argv.slice(2);
if (!out || shots.length === 0) {
  console.error('Usage: contact-sheet.mjs <out.png> <shot.png>…');
  process.exit(2);
}

const tiles = await Promise.all(
  shots.map(async (shot) => {
    const png = await readFile(shot);
    // A PNG stores its width in bytes 16-19.
    const width = png.readUInt32BE(16) > 700 ? 636 : 312;
    const src = `data:image/png;base64,${png.toString('base64')}`;
    return `<figure style="margin:0">${basename(shot, '.png')}<img src="${src}" style="display:block;width:${width}px"></figure>`;
  }),
);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 200 } });
  await page.setContent(
    `<body style="margin:0;padding:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:start;background:#bbb;font:14px sans-serif">${tiles.join('')}`,
  );
  await page.screenshot({ path: out, fullPage: true });
  console.log(`${out}: ${shots.length} shots`);
} finally {
  await browser.close();
}
