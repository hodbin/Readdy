import { judgeTyped, buildChoices } from '../answer';
import { reminderTimes } from '../reminders';
import { streakDays, summariseWord } from '../stats';

const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();
const cardOf = (phase: 0 | 1 | 2 | 3, scheduledDays: number, due: number, suspended = false) => ({
  phase,
  scheduledDays,
  due,
  suspended,
});

describe('judgeTyped', () => {
  it('forgives one slip in a longer word, two in a long one', () => {
    expect(judgeTyped('recieve', 'receive')).toBe('close');
    expect(judgeTyped('receive', 'receive')).toBe('correct');
    expect(judgeTyped('recive', 'receive')).toBe('close');
    expect(judgeTyped('resive', 'receive')).toBe('wrong');
    expect(judgeTyped('neccesary', 'necessary')).toBe('close');
  });

  it('gives short words no tolerance', () => {
    expect(judgeTyped('bas', 'bus')).toBe('wrong');
    expect(judgeTyped('from', 'form')).toBe('wrong');
    expect(judgeTyped('', 'bus')).toBe('wrong');
  });

  it('judges a phrase as a whole', () => {
    expect(judgeTyped('gave up', 'gave … up')).toBe('correct');
    expect(judgeTyped('gave op', 'gave … up')).toBe('close');
    expect(judgeTyped('take off', 'gave … up')).toBe('wrong');
  });
});

describe('buildChoices shape', () => {
  it('prefers options that look like the answer', () => {
    const others = ['a b', 'c d', 'one', 'two', 'three', 'e f'];
    for (const r of [0.1, 0.5, 0.9]) {
      const single = buildChoices('week', others, () => r) ?? [];
      expect(single.filter((o) => o.includes(' '))).toEqual([]);
      const phrase = buildChoices('gave up', others, () => r) ?? [];
      expect(phrase.filter((o) => !o.includes(' '))).toEqual([]);
    }
  });

  it('falls back to other shapes when there are not enough', () => {
    expect(buildChoices('gave up', ['one', 'two', 'a b'], () => 0.3)).toHaveLength(4);
  });
});

describe('summariseWord', () => {
  it('is new until one card has been answered', () => {
    expect(summariseWord([cardOf(0, 0, 1), cardOf(0, 0, 1)], 0)).toMatchObject({
      status: 'new',
      nextDue: null,
    });
    expect(summariseWord([], 0).status).toBe('new');
  });

  it('is learning until every answered card has a long interval', () => {
    expect(summariseWord([cardOf(2, 30, 500), cardOf(1, 0, 200)], 0)).toMatchObject({
      status: 'learning',
      nextDue: 200,
    });
    expect(summariseWord([cardOf(2, 30, 500), cardOf(2, 5, 300)], 0).status).toBe('learning');
    expect(summariseWord([cardOf(2, 30, 500), cardOf(0, 0, 1)], 0)).toMatchObject({
      status: 'known',
      nextDue: 500,
    });
  });

  it('reports suspension and difficulty', () => {
    expect(summariseWord([cardOf(2, 30, 500, true), cardOf(0, 0, 1, true)], 3)).toMatchObject({
      status: 'suspended',
      nextDue: null,
      difficult: true,
    });
    expect(summariseWord([cardOf(1, 0, 5)], 1).difficult).toBe(false);
    expect(summariseWord([cardOf(1, 0, 5)], 2).difficult).toBe(true);
  });
});

describe('streakDays', () => {
  it('counts back from today over days with answers', () => {
    expect(streakDays([at(14, 9), at(15, 22), at(16, 8)], at(16, 12))).toBe(3);
    expect(streakDays([at(13, 9), at(15, 22), at(16, 8)], at(16, 12))).toBe(2);
  });

  it('is kept until the day ends when today has no answer yet', () => {
    expect(streakDays([at(14, 9), at(15, 9)], at(16, 12))).toBe(2);
    expect(streakDays([at(14, 9)], at(16, 12))).toBe(0);
    expect(streakDays([], at(16, 12))).toBe(0);
  });

  it('counts answers after midnight for the evening before', () => {
    // 15th evening and 01:30 on the 17th (still the 16th's study day).
    expect(streakDays([at(15, 21), at(17, 1, 30)], at(17, 2))).toBe(2);
  });
});

describe('reminderTimes', () => {
  it('starts today when the time is still ahead and cards remain', () => {
    const times = reminderTimes(at(16, 12), 20, 30, false, 3);
    expect(times).toEqual([at(16, 20, 30), at(17, 20, 30), at(18, 20, 30)]);
  });

  it('starts tomorrow when the time has passed or today is done', () => {
    expect(reminderTimes(at(16, 21), 20, 30, false, 2)).toEqual([at(17, 20, 30), at(18, 20, 30)]);
    expect(reminderTimes(at(16, 12), 20, 30, true, 2)).toEqual([at(17, 20, 30), at(18, 20, 30)]);
  });

  it('plans two weeks by default', () => {
    expect(reminderTimes(at(16, 12), 20, 0, false)).toHaveLength(14);
  });
});
