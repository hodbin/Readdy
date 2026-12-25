// Books whose copyright has run out, in their authors' words. Each chapter
// is a text of content/texts that names the book; the order is the list here.
// The words come from old printed editions; nothing of the transcription a
// text was taken from (its name, header or licence) is kept.
import theAdventuresOfSherlockHolmes from './covers/the-adventures-of-sherlock-holmes.png';
import theHappyPrinceAndOtherTales from './covers/the-happy-prince-and-other-tales.png';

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
];
