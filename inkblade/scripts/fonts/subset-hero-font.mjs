import { readFile, writeFile } from 'node:fs/promises';
import subsetFont from 'subset-font';

const input = await readFile(process.argv[2]);
const output = await subsetFont(input, '影之墨', { targetFormat: 'woff2' });
await writeFile(process.argv[3], output);
console.log(`Hero font subset: ${Math.round(output.length / 1024)}KB`);

