import { LEVELS, TOPICS, type Level, type Topic } from './types';

/** Why the user reads English: asked once, kept for choosing what to offer later. */
export const GOALS = ['exam', 'work', 'academic', 'general'] as const;
export type Goal = (typeof GOALS)[number];

/** What the user likes to read about: the topics of the texts, and stories. */
export type Interest = Topic | 'story';
export const INTERESTS: Interest[] = [...TOPICS, 'story'];

/**
 * What the user said about themselves when the app was first opened. It
 * stays on the phone. A question left unanswered is null or empty: the user
 * may skip all three.
 */
export interface Profile {
  level: Level | null;
  interests: Interest[];
  goal: Goal | null;
}
export const NO_PROFILE: Profile = { level: null, interests: [], goal: null };

/** Null when nothing was kept yet: the questions have not been asked. */
export function parseProfile(raw: string | null | undefined): Profile | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Profile> | null;
    if (!value || typeof value !== 'object') return null;
    return {
      level: LEVELS.includes(value.level as Level) ? (value.level as Level) : null,
      interests: Array.isArray(value.interests)
        ? INTERESTS.filter((interest) => (value.interests as unknown[]).includes(interest))
        : [],
      goal: GOALS.includes(value.goal as Goal) ? (value.goal as Goal) : null,
    };
  } catch {
    return null;
  }
}

/** How many texts are suggested at the top of the list. */
export const SUGGEST_COUNT = 3;

interface Suggestable {
  level?: Level;
  genre?: string;
  topic?: Topic;
}

const interestOf = (text: Suggestable): Interest | undefined =>
  text.genre === 'story' ? 'story' : text.topic;

/**
 * Texts to read next: not begun, of the user's level, what they like to read
 * about first and the rest of the level after it, in the order given.
 * Nothing without a level: then there is no ground to choose on.
 */
export function suggest<T extends Suggestable>(
  texts: readonly T[],
  profile: Profile,
  isUnread: (text: T) => boolean,
  count: number = SUGGEST_COUNT,
): T[] {
  if (profile.level === null) return [];
  const open = texts.filter((text) => text.level === profile.level && isUnread(text));
  const liked = (text: T) => {
    const interest = interestOf(text);
    return interest !== undefined && profile.interests.includes(interest);
  };
  return [...open.filter(liked), ...open.filter((text) => !liked(text))].slice(0, count);
}
