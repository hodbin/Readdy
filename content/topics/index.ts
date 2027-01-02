import type { ImageSourcePropType } from 'react-native';

import type { Topic } from '../../src/content/types';

import geography from './geography.jpg';
import history from './history.jpg';
import nature from './nature.jpg';
import science from './science.jpg';
import society from './society.jpg';
import story from './story.jpg';
import technology from './technology.jpg';

/**
 * The small picture beside a text in a list: one for each topic and one for
 * a story, drawn for the app like the covers of the books (the `.svg` beside
 * each is what it was drawn from).
 */
export const TOPIC_PICTURES: Record<Topic | 'story', ImageSourcePropType> = {
  technology,
  science,
  history,
  geography,
  nature,
  society,
  story,
};
