// The person this desktop belongs to. The one that comes with it is made up: put yourself here, and set
// `fictional` to false so that the windows stop saying so. `npm run build` names any field that is wrong.
// `place` may be left out. A real email address stops the leak scan until you allow it: `npm run scan` prints a
// line for it, which goes into scan-allow.txt under a line that starts with # and says why.

/** @type {import('../src/types.js').Person} */
export default {
  fictional: true,
  name: 'Mira Tidewell',
  role: 'Interface designer and engineer',
  place: 'Saltmere, a harbour town',
  about: [
    'I design and build small tools that should be clear at a glance: weather for people in boats, a tide clock for the kitchen wall, interface sounds that stay out of the way.',
    'Before that I spent six years on the island ferries, first fixing the radios and then the software behind the timetable boards. That is where I learned that people read a screen for two seconds, often in the rain.',
    'I live in Saltmere with a cat called Halyard and more glass floats than one window can hold.',
  ],
  // Addresses that start with https://, http:// or mailto:. An empty list is fine.
  links: [
    { label: 'Email', href: 'mailto:mira@example.com' },
    { label: 'Portfolio', href: 'https://example.com/' },
    { label: 'Code', href: 'https://example.org/' },
  ],
};
