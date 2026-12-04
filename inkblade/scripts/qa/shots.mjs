import puppeteer from 'puppeteer-core';
import { mkdir } from 'node:fs/promises';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASE = 'http://127.0.0.1:4173/';
const OUT = 'data/raw/shots';

const pages = [
  ['home', ''],
  ['titles', 'titles'],
  ['books', 'books'],
  ['book-hua', 'books/hua-the-bride'],
  ['book-moji', 'books/mojis-final-letter'],
  ['places', 'places'],
  ['place-pangzhen', 'places/pangzhen'],
  ['hands', 'hands'],
  ['about', 'about'],
];

await mkdir(OUT, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });

for (const [name, route] of pages) {
  await page.goto(`${BASE}#/${route}`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    window.scrollTo(0, 0);
    await Promise.all(
      [...document.images].map((image) =>
        image.complete
          ? null
          : new Promise((resolve) => {
              image.addEventListener('load', resolve, { once: true });
              image.addEventListener('error', resolve, { once: true });
            }),
      ),
    );
  });
  await new Promise((resolve) => setTimeout(resolve, 400));
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log(name, await page.title());
}

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
for (const [name, route] of [
  ['mobile-home', ''],
  ['mobile-books', 'books'],
  ['mobile-book', 'books/hua-the-bride'],
  ['mobile-places', 'places/pangzhen'],
]) {
  await page.goto(`${BASE}#/${route}`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log(name, await page.title());
}

await browser.close();

