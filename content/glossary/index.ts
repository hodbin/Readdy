// One folder per explanation language, one file per text. Metro needs static
// imports, so every file is listed here by hand; a unit test fails if a JSON
// file in these folders is missing from the list.
import trTheLastBusHome from './tr/the-last-bus-home.json';
import trTheMapOfQuietPlaces from './tr/the-map-of-quiet-places.json';
import trTheRepairCafe from './tr/the-repair-cafe.json';
import trWhyWeForgetNewWords from './tr/why-we-forget-new-words.json';

export const GLOSSARY_FILES: Record<string, unknown[]> = {
  tr: [trTheLastBusHome, trTheRepairCafe, trWhyWeForgetNewWords, trTheMapOfQuietPlaces],
};
