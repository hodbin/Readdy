import { NO_PROFILE, parseProfile, suggest, type Profile } from '../profile';

const TEXTS = [
  { id: 'a', level: 'B1', genre: 'real', topic: 'history' },
  { id: 'b', level: 'B2', genre: 'real', topic: 'science' },
  { id: 'c', level: 'B2', genre: 'story' },
  { id: 'd', level: 'B2', genre: 'real', topic: 'history' },
  { id: 'e', level: 'B2', genre: 'article', topic: 'nature' },
  { id: 'f', level: 'B2', genre: 'real', topic: 'science' },
] as const;

const ids = (profile: Profile, read: string[] = [], count?: number) =>
  suggest(TEXTS, profile, (text) => !read.includes(text.id), count).map((text) => text.id);

describe('the profile', () => {
  it('reads what was kept and drops what it does not know', () => {
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile('not json')).toBeNull();
    expect(parseProfile('{}')).toEqual(NO_PROFILE);
    expect(
      parseProfile('{"level":"B2","interests":["story","cooking","science"],"goal":"exam"}'),
    ).toEqual({ level: 'B2', interests: ['science', 'story'], goal: 'exam' });
    expect(parseProfile('{"level":"A1","goal":"fun"}')).toEqual(NO_PROFILE);
  });

  it('suggests unread texts of the level, the liked topics first', () => {
    const profile: Profile = { level: 'B2', interests: ['history', 'story'], goal: null };
    expect(ids(profile)).toEqual(['c', 'd', 'b']);
    expect(ids(profile, ['c'])).toEqual(['d', 'b', 'e']);
    expect(ids(profile, [], 5)).toEqual(['c', 'd', 'b', 'e', 'f']);
  });

  it('keeps the order of the list without interests and suggests nothing without a level', () => {
    expect(ids({ level: 'B2', interests: [], goal: null })).toEqual(['b', 'c', 'd']);
    expect(ids({ level: null, interests: ['history'], goal: null })).toEqual([]);
    expect(ids({ level: 'C2', interests: [], goal: null })).toEqual([]);
  });
});
