// The icons a window can have. Each is the inside of a 48 by 48 drawing, made for this project: white shapes
// that stand on the glossy tile the stylesheet draws.

/** @type {Readonly<Record<string, string>>} */
export const ICONS = Object.freeze({
  window:
    '<rect x="11" y="13" width="26" height="22" rx="3" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M11 20h26" stroke="#fff" stroke-width="2.6"/>',
  globe:
    '<circle cx="24" cy="24" r="12.5" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M11.5 24h25M24 11.5c7 7.5 7 17.5 0 25M24 11.5c-7 7.5-7 17.5 0 25" fill="none" stroke="#fff" stroke-width="2.2"/>',
  brush:
    '<path d="M35.5 11.5 22 25l3.5 3.5L38 14.5c1.6-2-.6-4.6-2.5-3Z" fill="#fff"/><path d="M20 27.5c-4.2 0-5 3-5.4 5.2-.3 1.5-1.3 2.4-3 2.8 5.5 2.6 12.7.8 12.4-4.5Z" fill="#fff"/>',
  book: '<path d="M24 15.5c-3.5-2.6-8-3-12.5-2.5v19c4.5-.5 9-.1 12.5 2.5 3.5-2.6 8-3 12.5-2.5V13c-4.5-.5-9-.1-12.5 2.5Z" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 15.5v19" stroke="#fff" stroke-width="2.2"/>',
  note: '<path d="M20 32V14.5l14-3V29" fill="none" stroke="#fff" stroke-width="2.8" stroke-linejoin="round"/><circle cx="16.5" cy="32" r="3.8" fill="#fff"/><circle cx="30.5" cy="29" r="3.8" fill="#fff"/>',
  person:
    '<circle cx="24" cy="18" r="6.5" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M12.5 36c1.5-6.5 6.2-9.5 11.5-9.5s10 3 11.5 9.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>',
  folder:
    '<path d="M11 16.5a2.5 2.5 0 0 1 2.5-2.5h7l3 3.5h11a2.5 2.5 0 0 1 2.5 2.5V33a2.5 2.5 0 0 1-2.5 2.5h-21A2.5 2.5 0 0 1 11 33Z" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/>',
  terminal:
    '<rect x="10" y="12" width="28" height="24" rx="3" fill="none" stroke="#fff" stroke-width="2.6"/><path d="m16 20 5 4-5 4M25 29h7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  chat: '<path d="M13 13h22a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H24l-7 6v-6h-4a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3Z" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/>',
});
