import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { stat } from 'node:fs/promises';
import { glob } from 'node:fs/promises';
import subsetFont from 'subset-font';

// 标题用一套、小字用另一套；都按站点实际用到的字做子集，源文件放 data/raw/fonts/（不进版本库）。
// 源文件缺失的条目会跳过，沿用仓库里已有的子集文件。
const FONTS = [
  { source: 'data/raw/fonts/DuiJiuDangGeXingShu-Regular.ttf', target: 'src/assets/fonts/DuiJiuDangGeXingShu-subset.woff2' },
  { source: 'data/raw/fonts/MaShanZheng-Regular.ttf', target: 'src/assets/fonts/MaShanZheng-subset.woff2' },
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
