// A site that only the tests build, so that changing aero.config.js cannot break them.
const title = 'A window with a title far too long for the bar it has to fit in';

/** @type {import('../../src/types.js').Config} */
export default {
  name: 'Anunbrokennamethatgoesonandonandonforever',
  title: 'Test site',
  description: 'Only for the tests.',
  lang: 'en',
  listed: false,
  tint: '#f5f5dc',
  logo: 'pictures/logo.svg',
  wallpaper: 'pictures/wallpaper.svg',
  sound: null,
  repository: null,
  windows: [
    { id: 'first', title: 'First', icon: 'globe' },
    { id: 'second', title: 'Second', icon: 'brush' },
    { id: 'slow', title: 'Slow', icon: 'book' },
    { id: 'broken', title: 'Broken', icon: 'chat' },
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `more-${i + 1}`,
      title: `${title} ${i + 1}`,
      icon: 'window',
    })),
  ],
};
