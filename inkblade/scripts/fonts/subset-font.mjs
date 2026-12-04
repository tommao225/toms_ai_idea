import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { glob } from 'node:fs/promises';
import subsetFont from 'subset-font';

const source = 'src/assets/fonts/MaShanZheng-Regular.ttf';
const target = 'src/assets/fonts/MaShanZheng-subset.woff2';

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

const input = await readFile(source);
const output = await subsetFont(input, [...chars].join(''), { targetFormat: 'woff2' });
await mkdir('src/assets/fonts', { recursive: true });
await writeFile(target, output);
console.log(`chars=${chars.size} ${Math.round(input.length / 1024)}KB -> ${Math.round(output.length / 1024)}KB`);
