// Holds the code a first visit loads to 80 KB, compressed as a server sends it.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 80;
const dist = new URL('../dist/', import.meta.url).pathname;
const files = (
  await readdir(decodeURIComponent(dist), { recursive: true })
).filter((name) =>
  /^(src|windows|content)\/.*\.(js|css)$|^(index\.html|theme\.css)$/.test(
    name.replaceAll('\\', '/'),
  ),
);
let bytes = 0;
for (const name of files)
  bytes += gzipSync(
    await readFile(join(decodeURIComponent(dist), name)),
  ).length;
const kb = bytes / 1024;
console.log(
  `Code: ${kb.toFixed(1)} KB of ${LIMIT_KB} KB (gzip, ${files.length} files)`,
);
if (kb > LIMIT_KB) process.exit(1);
