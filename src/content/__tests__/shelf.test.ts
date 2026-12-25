import {
  NO_FILTER,
  parseShelfFilter,
  percentRead,
  readStateOf,
  readingMinutes,
  shelve,
  toContinue,
  type ReadState,
} from '../shelf';
import type { Level } from '../types';

describe('the list of texts', () => {
  const texts: { id: string; level: Level; state: ReadState }[] = [
    { id: 'a', level: 'B1', state: 'read' },
    { id: 'b', level: 'B1', state: 'unread' },
    { id: 'c', level: 'B2', state: 'started' },
    { id: 'd', level: 'B1', state: 'started' },
  ];
  const ids = (level: Level | null, state: ReadState | null) =>
    shelve(
      texts,
      { level, state },
      (text) => text.level,
      (text) => text.state,
    ).map((text) => text.id);

  it('tells unread, started and read apart', () => {
    expect(readStateOf(false, undefined)).toBe('unread');
    expect(readStateOf(false, 0)).toBe('unread');
    expect(readStateOf(false, 0.001)).toBe('started');
    expect(readStateOf(false, 0.4)).toBe('started');
    expect(readStateOf(true, 0.4)).toBe('read');
  });

  it('puts the read texts last and keeps the order otherwise', () => {
    expect(ids(null, null)).toEqual(['b', 'c', 'd', 'a']);
    expect(ids('B1', null)).toEqual(['b', 'd', 'a']);
    expect(ids('B1', 'started')).toEqual(['d']);
    expect(ids('C2', null)).toEqual([]);
  });

  it('offers the texts opened last and not read', () => {
    const places = {
      old: { fraction: 0.5, updatedAt: 10 },
      new: { fraction: 0.3, updatedAt: 30 },
      done: { fraction: 0.9, updatedAt: 40 },
      opened: { fraction: 0, updatedAt: 50 },
      gone: { fraction: 0.5, updatedAt: 60 },
    };
    const list = toContinue(
      places,
      (id) => id === 'done',
      (id) => id !== 'gone',
    );
    expect(list).toEqual(['opened', 'new', 'old']);
    expect(
      toContinue(
        places,
        () => false,
        () => true,
        2,
      ),
    ).toEqual(['gone', 'opened']);
  });

  it('gives minutes and a percentage that never mislead', () => {
    expect(readingMinutes(40)).toBe(1);
    expect(readingMinutes(520)).toBe(4);
    expect(percentRead(0.004)).toBe(0);
    expect(percentRead(0.37)).toBe(37);
    expect(percentRead(1)).toBe(99);
  });

  it('reads a kept filter and ignores a broken one', () => {
    expect(parseShelfFilter('{"level":"C1","state":"read"}')).toEqual({
      level: 'C1',
      state: 'read',
    });
    expect(parseShelfFilter('{"level":"A1","state":7}')).toEqual(NO_FILTER);
    expect(parseShelfFilter('nonsense')).toEqual(NO_FILTER);
    expect(parseShelfFilter(null)).toEqual(NO_FILTER);
  });
});

describe('suggestedFirst', () => {
  it('puts the suggestions the filter kept first and leaves the rest in order', () => {
    const { suggestedFirst } = jest.requireActual<typeof import('../shelf')>('../shelf');
    expect(suggestedFirst(['a', 'b', 'c', 'd'], ['c', 'x', 'b'])).toEqual(['c', 'b', 'a', 'd']);
    expect(suggestedFirst(['a', 'b'], [])).toEqual(['a', 'b']);
  });
});
