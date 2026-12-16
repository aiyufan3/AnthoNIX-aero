// The small pictures that browsers and phones want besides the logo: favicon.ico for the tabs of a browser that
// shows no SVG there, and apple-touch-icon.png for a phone's home screen. They lie next to the logo with
// icons.json, which holds the fingerprint of the logo they were made from, and go with the site only while that is
// still the logo: made from another, they would show the wrong picture. `npm run icons` makes them again.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

export const ICO = 'favicon.ico';
export const TOUCH = 'apple-touch-icon.png';
export const STAMP = 'icons.json';

/** @param {Buffer} data */
export const fingerprint = (data) =>
  createHash('sha256').update(data).digest('hex');

/**
 * Where the icons made from this logo are, in the project, or null when there are none for it.
 * @param {string} root The project.
 * @param {string} logo The logo's path in the project.
 * @returns {{ ico: string, touch: string } | null}
 */
export function iconsFor(root, logo) {
  const folder = posix.dirname(posix.normalize(logo));
  const paths = {
    ico: posix.join(folder, ICO),
    touch: posix.join(folder, TOUCH),
  };
  const stamp = join(root, folder, STAMP);
  if (
    !existsSync(stamp) ||
    !Object.values(paths).every((path) => existsSync(join(root, path)))
  )
    return null;
  /** @type {unknown} */
  let made;
  try {
    made = JSON.parse(readFileSync(stamp, 'utf8'));
  } catch {
    return null;
  }
  const { logo: from, sha256 } = /** @type {Record<string, unknown>} */ (
    made ?? {}
  );
  const same =
    from === posix.basename(logo) &&
    sha256 === fingerprint(readFileSync(join(root, logo)));
  return same ? paths : null;
}

/**
 * An .ico file that holds PNG pictures, as every browser of the last ten years reads it.
 * @param {{ size: number, png: Buffer }[]} images
 */
export function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    // 0 stands for 256 and more.
    head.writeUInt8(size < 256 ? size : 0, at);
    head.writeUInt8(size < 256 ? size : 0, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map(({ png }) => png)]);
}
