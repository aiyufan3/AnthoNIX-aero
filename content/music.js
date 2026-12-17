// The songs of the Music window. Each is a video on YouTube, played by YouTube's own player inside the window, with
// its picture in sight as YouTube asks; nothing of the music itself is kept here. Put your own songs in, in the order
// they should play: `video` is the id at the end of a YouTube address, and `album` and `year` may be left out.

/** @type {import('../src/types.js').Music} */
export default {
  mix: 'AnthoNIX Mix',
  tracks: [
    {
      video: 'A2zKARkpDW4',
      title: 'Dayvan Cowboy',
      artist: 'Boards of Canada',
      album: 'The Campfire Headphase',
      year: 2005,
    },
    {
      video: 'Unp70TAsPvo',
      title: 'Ginseng Strip 2002',
      artist: 'Yung Lean',
      album: 'Lavender',
      year: 2013,
    },
    {
      video: 'PsO6ZnUZI0g',
      title: 'Stronger',
      artist: 'Kanye West',
      album: 'Graduation',
      year: 2007,
    },
    {
      video: 'sy1dYFGkPUE',
      title: 'D.A.N.C.E.',
      artist: 'Justice',
      album: '† (Cross)',
      year: 2007,
    },
    {
      video: 'auzfTPp4moA',
      title: 'Heads Will Roll',
      artist: 'Yeah Yeah Yeahs',
      album: "It's Blitz!",
      year: 2009,
    },
  ],
};
