// Books whose copyright has run out, in their authors' words. Each chapter
// is a text of content/texts that names the book; the order is the list here.
// The words come from old printed editions; nothing of the transcription a
// text was taken from (its name, header or licence) is kept.
import alicesAdventuresInWonderland from './covers/alices-adventures-in-wonderland.png';
import anOccurrenceAtOwlCreekBridge from './covers/an-occurrence-at-owl-creek-bridge.png';
import theAdventuresOfSherlockHolmes from './covers/the-adventures-of-sherlock-holmes.png';
import theHappyPrinceAndOtherTales from './covers/the-happy-prince-and-other-tales.png';
import theTimeMachine from './covers/the-time-machine.png';
import theYellowWallpaper from './covers/the-yellow-wallpaper.png';

export const BOOK_FILES = [
  {
    id: 'the-happy-prince-and-other-tales',
    title: 'The Happy Prince and Other Tales',
    author: 'Oscar Wilde',
    year: 1888,
    level: 'C1',
    cover: theHappyPrinceAndOtherTales,
    chapters: [
      'the-happy-prince',
      'the-nightingale-and-the-rose',
      'the-selfish-giant',
      'the-devoted-friend',
      'the-remarkable-rocket',
    ],
  },
  {
    id: 'the-adventures-of-sherlock-holmes',
    title: 'The Adventures of Sherlock Holmes',
    author: 'Arthur Conan Doyle',
    year: 1892,
    level: 'C1',
    cover: theAdventuresOfSherlockHolmes,
    chapters: [
      'a-scandal-in-bohemia',
      'the-red-headed-league',
      'a-case-of-identity',
      'the-boscombe-valley-mystery',
      'the-five-orange-pips',
      'the-man-with-the-twisted-lip',
      'the-adventure-of-the-blue-carbuncle',
      'the-adventure-of-the-speckled-band',
      'the-adventure-of-the-engineers-thumb',
      'the-adventure-of-the-noble-bachelor',
      'the-adventure-of-the-beryl-coronet',
      'the-adventure-of-the-copper-beeches',
    ],
  },
  {
    id: 'the-time-machine',
    title: 'The Time Machine',
    author: 'H. G. Wells',
    year: 1895,
    level: 'C1',
    cover: theTimeMachine,
    chapters: [
      'the-time-machine-01-introduction',
      'the-time-machine-02-the-machine',
      'the-time-machine-03-the-time-traveller-returns',
      'the-time-machine-04-time-travelling',
      'the-time-machine-05-in-the-golden-age',
      'the-time-machine-06-the-sunset-of-mankind',
      'the-time-machine-07-a-sudden-shock',
      'the-time-machine-08-explanation',
      'the-time-machine-09-the-morlocks',
      'the-time-machine-10-when-night-came',
      'the-time-machine-11-the-palace-of-green-porcelain',
      'the-time-machine-12-in-the-darkness',
      'the-time-machine-13-the-trap-of-the-white-sphinx',
      'the-time-machine-14-the-further-vision',
      'the-time-machine-15-the-time-travellers-return',
      'the-time-machine-16-after-the-story',
      'the-time-machine-17-epilogue',
    ],
  },
  {
    id: 'alices-adventures-in-wonderland',
    title: 'Alice’s Adventures in Wonderland',
    author: 'Lewis Carroll',
    year: 1865,
    level: 'B2',
    cover: alicesAdventuresInWonderland,
    chapters: [
      'alice-01-down-the-rabbit-hole',
      'alice-02-the-pool-of-tears',
      'alice-03-a-caucus-race-and-a-long-tale',
      'alice-04-the-rabbit-sends-in-a-little-bill',
      'alice-05-advice-from-a-caterpillar',
      'alice-06-pig-and-pepper',
      'alice-07-a-mad-tea-party',
      'alice-08-the-queens-croquet-ground',
      'alice-09-the-mock-turtles-story',
      'alice-10-the-lobster-quadrille',
      'alice-11-who-stole-the-tarts',
      'alice-12-alices-evidence',
    ],
  },
  {
    id: 'the-yellow-wallpaper',
    title: 'The Yellow Wallpaper',
    author: 'Charlotte Perkins Gilman',
    year: 1892,
    level: 'C1',
    cover: theYellowWallpaper,
    chapters: ['the-yellow-wallpaper'],
  },
  {
    id: 'an-occurrence-at-owl-creek-bridge',
    title: 'An Occurrence at Owl Creek Bridge',
    author: 'Ambrose Bierce',
    year: 1890,
    level: 'C1',
    cover: anOccurrenceAtOwlCreekBridge,
    chapters: ['an-occurrence-at-owl-creek-bridge'],
  },
];
