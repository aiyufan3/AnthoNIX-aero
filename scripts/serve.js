// Serves dist/ on this computer only, to look at the site before it is published.
//   node scripts/serve.js [--port 4180] [--base /some/path/] [--dir dist]
import { createReadStream, realpathSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/** @type {Record<string, string>} */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.avif': 'image/avif',
  '.ico': 'image/vnd.microsoft.icon',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
};

/**
 * The file an address stands for, or null when it is outside the site.
 * @param {string} dir
 * @param {string} base Starts and ends with a slash.
 * @param {string} url
 */
export function fileFor(dir, base, url) {
  let path;
  try {
    path = decodeURIComponent(url.split(/[?#]/)[0]);
  } catch {
    return null;
  }
  if (!path.startsWith(base) || path.includes('\0')) return null;
  const file = resolve(dir, `./${path.slice(base.length)}`);
  if (file !== dir && !file.startsWith(dir + sep)) return null;
  return path.endsWith('/') ? join(file, 'index.html') : file;
}

/** @param {string} dir @param {string} base */
export const createSite = (dir, base) =>
  createServer(async (request, response) => {
    const file = fileFor(dir, base, request.url ?? '/');
    const found = file && (await stat(file).catch(() => null));
    if (!file || !found || !found.isFile()) {
      response
        .writeHead(404, { 'content-type': 'text/plain' })
        .end('Not found');
      return;
    }
    response.writeHead(200, {
      'content-type':
        TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    createReadStream(file)
      .on('error', () => response.destroy())
      .pipe(response);
  });

const started = process.argv[1] && realpathSync(process.argv[1]);
if (started === realpathSync(fileURLToPath(import.meta.url))) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { values } = parseArgs({
    options: {
      port: { type: 'string', default: '4180' },
      base: { type: 'string', default: '/' },
      dir: { type: 'string', default: join(root, 'dist') },
    },
  });
  const base = `/${values.base}/`.replace(/\/+/g, '/');
  createSite(resolve(values.dir), base).listen(
    Number(values.port),
    '127.0.0.1',
    () => console.log(`http://127.0.0.1:${values.port}${base}`),
  );
}
