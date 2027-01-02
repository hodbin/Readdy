import type { ImageSourcePropType } from 'react-native';

import type { Topic } from '../../src/content/types';

import technology1 from './technology-1.jpg';
import technology2 from './technology-2.jpg';
import science1 from './science-1.jpg';
import science2 from './science-2.jpg';
import history1 from './history-1.jpg';
import history2 from './history-2.jpg';
import geography1 from './geography-1.jpg';
import geography2 from './geography-2.jpg';
import nature1 from './nature-1.jpg';
import nature2 from './nature-2.jpg';
import society1 from './society-1.jpg';
import society2 from './society-2.jpg';
import story1 from './story-1.jpg';
import story2 from './story-2.jpg';
import story3 from './story-3.jpg';

/**
 * The small pictures beside a text in a list, in the manner of the book
 * covers: white paper over a grey photograph with a torn upper edge. A topic
 * has two and a story three (see `SOURCES.md`).
 */
const TOPIC_PICTURES: Record<Topic | 'story', ImageSourcePropType[]> = {
  technology: [technology1, technology2],
  science: [science1, science2],
  history: [history1, history2],
  geography: [geography1, geography2],
  nature: [nature1, nature2],
  society: [society1, society2],
  story: [story1, story2, story3],
};

/** The picture beside a text in a list: always the same one for the same text. */
export function topicPicture(topic: Topic | 'story', id: string): ImageSourcePropType {
  const all = TOPIC_PICTURES[topic];
  let sum = 0;
  for (let at = 0; at < id.length; at++) sum = (sum * 31 + id.charCodeAt(at)) % 9973;
  return all[sum % all.length];
}
