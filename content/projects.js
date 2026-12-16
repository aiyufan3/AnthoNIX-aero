// What the person has made, one entry each, in any order: the Projects window puts the newest first. A new project
// is one more entry here and nothing else. `href` may be left out.

/** @type {import('../src/types.js').Project[]} */
export default [
  {
    title: 'Tidewatch',
    year: 2026,
    summary:
      'A tide clock for the kitchen wall. One hand shows how far the water is from the harbour steps; there is nothing else to read.',
    tags: ['hardware', 'e-ink', 'design'],
    href: 'https://example.com/tidewatch',
  },
  {
    title: 'Bearing',
    year: 2025,
    summary:
      'Weather for small boats: wind, swell and the next six hours, in type large enough to read with wet hands.',
    tags: ['iOS', 'Swift', 'design'],
    href: 'https://example.com/bearing',
  },
  {
    title: 'Fog Signal',
    year: 2024,
    summary:
      'Forty interface sounds, synthesised to sound like bells and water, free to use in any app.',
    tags: ['audio', 'open source'],
  },
  {
    title: 'Glass Floats',
    year: 2023,
    summary:
      'Glossy buttons, panels and switches for the web in plain CSS, with no build step.',
    tags: ['CSS', 'design system', 'open source'],
  },
];
