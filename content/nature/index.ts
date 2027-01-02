// The pictures of the nature design: paintings whose copyright has run out,
// from a museum's open collection. Where each came from is in SOURCES.md.
import type { ImageSourcePropType } from 'react-native';

import type { Topic } from '../../src/content/types';

import coverTheHappyPrinceAndOtherTales from './cover-the-happy-prince-and-other-tales.jpg';
import coverTheAdventuresOfSherlockHolmes from './cover-the-adventures-of-sherlock-holmes.jpg';
import coverTheTimeMachine from './cover-the-time-machine.jpg';
import coverAlicesAdventuresInWonderland from './cover-alices-adventures-in-wonderland.jpg';
import coverTheYellowWallpaper from './cover-the-yellow-wallpaper.jpg';
import coverAnOccurrenceAtOwlCreekBridge from './cover-an-occurrence-at-owl-creek-bridge.jpg';
import coverTheCantervilleGhost from './cover-the-canterville-ghost.jpg';
import coverTheMonkeysPaw from './cover-the-monkeys-paw.jpg';
import coverTheGiftOfTheMagiAndOtherStories from './cover-the-gift-of-the-magi-and-other-stories.jpg';
import nature1 from './topic-nature-1.jpg';
import nature2 from './topic-nature-2.jpg';
import nature3 from './topic-nature-3.jpg';
import geography1 from './topic-geography-1.jpg';
import geography2 from './topic-geography-2.jpg';
import geography3 from './topic-geography-3.jpg';
import history1 from './topic-history-1.jpg';
import history2 from './topic-history-2.jpg';
import society1 from './topic-society-1.jpg';
import society2 from './topic-society-2.jpg';
import science1 from './topic-science-1.jpg';
import science2 from './topic-science-2.jpg';
import technology1 from './topic-technology-1.jpg';
import technology2 from './topic-technology-2.jpg';
import story1 from './topic-story-1.jpg';
import story2 from './topic-story-2.jpg';
import story3 from './topic-story-3.jpg';
import forest from './forest.jpg';

/** The forest behind the tabs in the design's light look. */
export const NATURE_FOREST: ImageSourcePropType = forest;

/** The painting on a book's cover, by the book's id. */
export const NATURE_COVERS: Record<string, ImageSourcePropType> = {
  'the-happy-prince-and-other-tales': coverTheHappyPrinceAndOtherTales,
  'the-adventures-of-sherlock-holmes': coverTheAdventuresOfSherlockHolmes,
  'the-time-machine': coverTheTimeMachine,
  'alices-adventures-in-wonderland': coverAlicesAdventuresInWonderland,
  'the-yellow-wallpaper': coverTheYellowWallpaper,
  'an-occurrence-at-owl-creek-bridge': coverAnOccurrenceAtOwlCreekBridge,
  'the-canterville-ghost': coverTheCantervilleGhost,
  'the-monkeys-paw': coverTheMonkeysPaw,
  'the-gift-of-the-magi-and-other-stories': coverTheGiftOfTheMagiAndOtherStories,
};

const TOPIC_PAINTINGS: Record<Topic | 'story', ImageSourcePropType[]> = {
  nature: [nature1, nature2, nature3],
  geography: [geography1, geography2, geography3],
  history: [history1, history2],
  society: [society1, society2],
  science: [science1, science2],
  technology: [technology1, technology2],
  story: [story1, story2, story3],
};

/** The painting beside a text in a list: always the same one for the same text. */
export function naturePicture(topic: Topic | 'story', id: string): ImageSourcePropType {
  const all = TOPIC_PAINTINGS[topic];
  let sum = 0;
  for (let at = 0; at < id.length; at++) sum = (sum * 31 + id.charCodeAt(at)) % 9973;
  return all[sum % all.length];
}
