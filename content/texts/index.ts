// Metro needs static imports, so every text file is listed here by hand.
// A unit test fails if a JSON file in this directory is missing from the list.
import theLastBusHome from './the-last-bus-home.json';
import theMapOfQuietPlaces from './the-map-of-quiet-places.json';
import theRepairCafe from './the-repair-cafe.json';
import whyWeForgetNewWords from './why-we-forget-new-words.json';

export const TEXT_FILES: unknown[] = [
  theLastBusHome,
  whyWeForgetNewWords,
  theRepairCafe,
  theMapOfQuietPlaces,
];
