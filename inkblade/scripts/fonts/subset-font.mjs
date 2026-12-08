import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { stat } from 'node:fs/promises';
import { glob } from 'node:fs/promises';
import subsetFont from 'subset-font';

// 两套站点字体：标题、正文。都按站点实际用到的字做子集，源文件放 data/raw/fonts/（不进版本库）。
// 源文件缺失的条目会跳过，沿用仓库里已有的子集文件。
const FONTS = [
  { source: 'data/raw/fonts/DuiJiuDangGeXingShu-Regular.ttf', target: 'src/assets/fonts/DuiJiuDangGeXingShu-subset.woff2' },
  { source: 'data/raw/fonts/MaShanZheng-Regular.ttf', target: 'src/assets/fonts/MaShanZheng-subset.woff2' },
];

// 字迹页：一张卡一套字体，只保留这张卡样例里出现的字，通常二三十个，几十 KB。
const HAND_FONTS = [
  { key: 'songfu', source: 'data/raw/fonts/hands/songfu.ttf' },
  { key: 'ahui', source: 'data/raw/fonts/hands/ahui.ttf' },
  { key: 'matchmaker', source: 'data/raw/fonts/hands/matchmaker.ttf' },
  { key: 'pengmeng', source: 'data/raw/fonts/hands/pengmeng.ttf' },
  { key: 'mojizi', source: 'data/raw/fonts/hands/mojizi.ttf' },
  { key: 'qixiao', source: 'data/raw/fonts/hands/qixiao.ttf' },
  { key: 'chenhutou', source: 'data/raw/fonts/hands/chenhutou.ttf' },
  { key: 'pangzhen-a', source: 'data/raw/fonts/hands/pangzhen-a.ttf' },
  { key: 'pangzhen-b', source: 'data/raw/fonts/hands/pangzhen-b.ttf' },
];

const files = [];
for await (const file of glob(['data/**/*.json', 'src/**/*.ts', 'src/**/*.html', 'index.html'])) {
  files.push(file);
}

const chars = new Set();
for (const file of files) {
  const text = await readFile(file, 'utf8');
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x20 && code <= 0x7e) chars.add(char);
    if (code >= 0x3000 && code <= 0x9fff) chars.add(char);
    if (code >= 0xf900 && code <= 0xfaff) chars.add(char);
    if (code >= 0xfe30 && code <= 0xffef) chars.add(char);
  }
}

await mkdir('src/assets/fonts', { recursive: true });
const text = [...chars].join('');

for (const font of FONTS) {
  const name = font.target.split('/').pop();
  const exists = await stat(font.source).then(() => true, () => false);
  if (!exists) {
    console.log(`${name}: 跳过（缺少 ${font.source}），沿用现有子集`);
    continue;
  }
  const input = await readFile(font.source);
  const output = await subsetFont(input, text, { targetFormat: 'woff2' });
  await writeFile(font.target, output);
  console.log(`${name}: chars=${chars.size} ${Math.round(input.length / 1024)}KB -> ${Math.round(output.length / 1024)}KB`);
}

// 从 hands.json 里取每张卡的样例，按 key 汇总用字。
const hands = JSON.parse(await readFile('data/hands.json', 'utf8'));
const byKey = new Map();
for (const hand of hands) {
  const keys = Array.isArray(hand.font) ? hand.font : [hand.font];
  for (const key of keys) {
    const prev = byKey.get(key) ?? '';
    byKey.set(key, prev + hand.sample + hand.name + hand.script);
  }
}

for (const font of HAND_FONTS) {
  const target = `src/assets/fonts/hand-${font.key}.woff2`;
  const exists = await stat(font.source).then(() => true, () => false);
  if (!exists) {
    console.log(`hand-${font.key}: 跳过（缺少 ${font.source}）`);
    continue;
  }
  const handText = byKey.get(font.key) ?? '';
  if (!handText) {
    console.log(`hand-${font.key}: 跳过（hands.json 里没人用这个 key）`);
    continue;
  }
  const input = await readFile(font.source);
  const output = await subsetFont(input, handText, { targetFormat: 'woff2' });
  await writeFile(target, output);
  console.log(`hand-${font.key}: chars=${new Set(handText).size} ${Math.round(input.length / 1024)}KB -> ${Math.round(output.length / 1024)}KB`);
}
