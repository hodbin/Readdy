// The pictures of the brand design: photographs whose copyright has run out, toned brown,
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
import geography from './topic-geography.jpg';
import history from './topic-history.jpg';
import nature from './topic-nature.jpg';
import science from './topic-science.jpg';
import society from './topic-society.jpg';
import story from './topic-story.jpg';
import technology from './topic-technology.jpg';

/** The photograph on a book's cover, by the book's id, in the order of the covers' numbers. */
export const BRAND_COVERS: Record<string, ImageSourcePropType> = {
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

/** The photograph beside a text in a list, by topic. */
export const BRAND_TOPICS: Record<Topic | 'story', ImageSourcePropType> = {
  technology,
  science,
  history,
  geography,
  nature,
  society,
  story,
};
