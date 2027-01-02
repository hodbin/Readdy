// The pictures of the museum design: paintings whose copyright has run out,
// from a museum's open collection. Where each came from is in SOURCES.md.
import type { ImageSourcePropType } from 'react-native';

import type { Topic } from '../../src/content/types';

import alice from './cover-alices-adventures-in-wonderland.jpg';
import owlCreek from './cover-an-occurrence-at-owl-creek-bridge.jpg';
import holmes from './cover-the-adventures-of-sherlock-holmes.jpg';
import canterville from './cover-the-canterville-ghost.jpg';
import magi from './cover-the-gift-of-the-magi-and-other-stories.jpg';
import happyPrince from './cover-the-happy-prince-and-other-tales.jpg';
import monkeysPaw from './cover-the-monkeys-paw.jpg';
import timeMachine from './cover-the-time-machine.jpg';
import yellowWallpaper from './cover-the-yellow-wallpaper.jpg';
import hero from './hero.jpg';
import geography from './topic-geography.jpg';
import history from './topic-history.jpg';
import nature from './topic-nature.jpg';
import science from './topic-science.jpg';
import society from './topic-society.jpg';
import story from './topic-story.jpg';
import technology from './topic-technology.jpg';
import technology2 from './topic-technology-2.jpg';
import technology3 from './topic-technology-3.jpg';
import science2 from './topic-science-2.jpg';
import science3 from './topic-science-3.jpg';
import history2 from './topic-history-2.jpg';
import history3 from './topic-history-3.jpg';
import geography2 from './topic-geography-2.jpg';
import geography3 from './topic-geography-3.jpg';
import nature2 from './topic-nature-2.jpg';
import nature3 from './topic-nature-3.jpg';
import nature4 from './topic-nature-4.jpg';
import society2 from './topic-society-2.jpg';
import society3 from './topic-society-3.jpg';
import society4 from './topic-society-4.jpg';
import story2 from './topic-story-2.jpg';
import story3 from './topic-story-3.jpg';
import story4 from './topic-story-4.jpg';
import story5 from './topic-story-5.jpg';

/** The painting at the head of the home tab. */
export const MUSEUM_HERO: ImageSourcePropType = hero;

/** The painting on a book's ticket, by the book's id, in the order of the tickets' numbers. */
export const MUSEUM_COVERS: Record<string, ImageSourcePropType> = {
  'the-happy-prince-and-other-tales': happyPrince,
  'the-adventures-of-sherlock-holmes': holmes,
  'the-time-machine': timeMachine,
  'alices-adventures-in-wonderland': alice,
  'the-yellow-wallpaper': yellowWallpaper,
  'an-occurrence-at-owl-creek-bridge': owlCreek,
  'the-canterville-ghost': canterville,
  'the-monkeys-paw': monkeysPaw,
  'the-gift-of-the-magi-and-other-stories': magi,
};

/** The paintings of each topic; a text takes one of its topic's by its id. */
const TOPIC_PAINTINGS: Record<Topic | 'story', ImageSourcePropType[]> = {
  technology: [technology, technology2, technology3],
  science: [science, science2, science3],
  history: [history, history2, history3],
  geography: [geography, geography2, geography3],
  nature: [nature, nature2, nature3, nature4],
  society: [society, society2, society3, society4],
  story: [story, story2, story3, story4, story5],
};

/** The painting beside a text in a list: always the same one for the same text. */
export function museumPicture(topic: Topic | 'story', id: string): ImageSourcePropType {
  const all = TOPIC_PAINTINGS[topic];
  let sum = 0;
  for (let at = 0; at < id.length; at++) sum = (sum * 31 + id.charCodeAt(at)) % 9973;
  return all[sum % all.length];
}
