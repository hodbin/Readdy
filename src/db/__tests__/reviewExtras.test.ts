import { createBackup, parseBackup } from '@/backup/backupFile';
import { createScheduler } from '@/review/scheduler';

import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import {
  getActivity,
  getPracticeItems,
  getReviewQueue,
  getTodayStats,
  listMissedToday,
  listCardsByWord,
  listWordProgress,
  nextDueTime,
  recordReview,
  resetWordProgress,
  setWordSuspended,
  undoReview,
} from '../reviewCards';
import { DEFAULT_REVIEW_SETTINGS, loadReviewSettings, saveReviewSettings } from '../reviewSettings';
import { deleteWord, importWords, listWords, saveWord } from '../savedWords';
import { setSetting } from '../settings';
import { createMemoryDriver } from '../testing/memoryDriver';
import { setTextRead } from '../textProgress';

const scheduler = createScheduler({ fuzz: false });
const DAY = 86_400_000;
const morning = new Date(2026, 11, 16, 9, 0).getTime();

async function add(db: DbDriver, word: string, at: number) {
  const { word: saved } = await saveWord(
    db,
    {
      surface: word,
      normalized: word,
      sentence: `A ${word} here.`,
      spans: [[2, 2 + word.length]],
      sourceType: 'manual',
    },
    at,
  );
  return saved;
}

async function answer(db: DbDriver, word: string, grade: 1 | 2 | 3 | 4, now: number) {
  const item = (await getReviewQueue(db, now)).find((i) => i.word.surface === word);
  if (!item) throw new Error(`${word} is not in the queue`);
  const next = scheduler.rate(item.card.state, grade, now);
  return { item, next, logId: await recordReview(db, item.card, grade, next, now) };
}

const surfaces = async (db: DbDriver, now: number, limit?: number) =>
  (await getReviewQueue(db, now, limit)).map(({ word }) => word.surface);

describe('review extras', () => {
  let db: DbDriver;

  beforeEach(async () => {
    db = createMemoryDriver();
    await migrate(db);
  });

  it('reports the activity of a period for the weekly summary', async () => {
    const kept = await add(db, 'week', morning - 10);
    const gone = await add(db, 'moon', morning - 5);
    await add(db, 'old', morning - 30 * DAY);
    await setTextRead(db, 'a', true, morning + 1);
    await answer(db, 'week', 1, morning);
    await answer(db, 'moon', 3, morning + 1000);
    await deleteWord(db, gone.id);

    const activity = await getActivity(db, morning - DAY, morning + DAY);
    expect(activity.answers).toEqual([
      { reviewedAt: morning, grade: 1, wordId: kept.id },
      // The answer still counts after its word was deleted.
      { reviewedAt: morning + 1000, grade: 3, wordId: null },
    ]);
    expect(activity.addedAt).toEqual([morning - 10]);
    expect(activity.readAt).toEqual([morning + 1]);
    expect((await getActivity(db, morning + DAY, morning + 2 * DAY)).answers).toEqual([]);
  });

  it('undoes an answer completely', async () => {
    await add(db, 'week', 1);
    const before = await listCardsByWord(db).then(() => getReviewQueue(db, morning));
    const { item, logId } = await answer(db, 'week', 4, morning);
    expect(await surfaces(db, morning)).toEqual([]);

    await undoReview(db, item.card, logId);
    expect(await getReviewQueue(db, morning)).toEqual(before);
    expect(await db.getAll('SELECT * FROM review_log')).toEqual([]);
    expect((await getTodayStats(db, morning)).answered).toBe(0);
    await expect(undoReview(db, item.card, logId)).rejects.toThrow();
  });

  it('respects the daily limit for new cards', async () => {
    for (let i = 0; i < 8; i++) await add(db, `word${i}`, i);
    expect(await surfaces(db, morning, 5)).toHaveLength(5);
    expect(await surfaces(db, morning, 50)).toHaveLength(8);
  });

  it('asks a review card any time during the day it falls due', async () => {
    await add(db, 'week', 1);
    const evening = new Date(2026, 11, 16, 21, 0).getTime();
    const { next } = await answer(db, 'week', 4, evening);
    const dueDay = new Date(next.due);
    const thatMorning = new Date(dueDay.getFullYear(), dueDay.getMonth(), dueDay.getDate(), 8);
    expect(thatMorning.getTime()).toBeLessThan(next.due);
    // The other direction is new and comes too; the reviewed card wins the day.
    const queue = await getReviewQueue(db, thatMorning.getTime());
    expect(queue.map(({ card }) => card.state.reps)).toEqual([1]);
    expect(await surfaces(db, thatMorning.getTime() - DAY)).toEqual(['week']);
  });

  it('stops asking a suspended word and resumes with its schedule kept', async () => {
    const week = await add(db, 'week', 1);
    await add(db, 'bus', 2);
    const { next } = await answer(db, 'week', 4, morning);
    await setWordSuspended(db, week.id, true);
    expect(await surfaces(db, next.due + DAY)).toEqual(['bus']);
    expect((await getPracticeItems(db)).map((i) => i.word.surface)).toEqual(['bus']);
    expect((await listWordProgress(db)).get(week.id)?.status).toBe('suspended');

    await setWordSuspended(db, week.id, false);
    const back = (await getReviewQueue(db, next.due)).find((i) => i.word.id === week.id);
    expect(back?.card.state).toEqual(next);
  });

  it('suspends a word that has no cards yet', async () => {
    const week = await add(db, 'week', 1);
    await setWordSuspended(db, week.id, true);
    expect(await surfaces(db, morning)).toEqual([]);
  });

  it('resets a word to new in both directions', async () => {
    const week = await add(db, 'week', 1);
    await answer(db, 'week', 4, morning);
    await resetWordProgress(db, week.id);
    const cards = (await listCardsByWord(db)).get(week.id) ?? [];
    expect(cards.map((c) => [c.direction, c.state.reps, c.state.phase])).toEqual([
      ['recognize', 0, 0],
      ['recall', 0, 0],
    ]);
    expect((await listWordProgress(db)).get(week.id)?.status).toBe('new');
  });

  it('reports where each word stands and which are difficult', async () => {
    const week = await add(db, 'week', 1);
    const bus = await add(db, 'bus', 2);
    const road = await add(db, 'road', 3);
    const { next } = await answer(db, 'week', 4, morning);
    await answer(db, 'bus', 1, morning);
    await answer(db, 'bus', 1, morning + 120_000);

    const progress = await listWordProgress(db);
    expect(progress.get(week.id)).toEqual({
      status: 'learning',
      nextDue: next.due,
      misses: 0,
      difficult: false,
    });
    expect(progress.get(bus.id)).toMatchObject({ status: 'learning', misses: 2, difficult: true });
    expect(progress.get(road.id)).toMatchObject({ status: 'new', nextDue: null });
  });

  it('counts today and the streak, with the day starting at four', async () => {
    await add(db, 'week', 1);
    await add(db, 'bus', 2);
    const yesterdayLate = new Date(2026, 11, 16, 1, 0).getTime(); // belongs to the 15th
    await answer(db, 'week', 4, yesterdayLate);
    expect(await getTodayStats(db, morning)).toEqual({ answered: 0, correct: 0, streak: 1 });

    await answer(db, 'bus', 1, morning);
    await answer(db, 'bus', 3, morning + 120_000);
    const [missed] = await listMissedToday(db, morning + 200_000);
    expect((await listWords(db)).find((word) => word.id === missed)?.surface).toBe('bus');
    expect(await listMissedToday(db, morning + 2 * DAY)).toEqual([]);
    expect(await getTodayStats(db, morning + 200_000)).toEqual({
      answered: 2,
      correct: 1,
      streak: 2,
    });
    expect((await getTodayStats(db, morning + 3 * DAY)).streak).toBe(0);
  });

  it('limits practice to the chosen words', async () => {
    await add(db, 'week', 1);
    const bus = await add(db, 'bus', 2);
    await add(db, 'road', 3);
    const only = await getPracticeItems(db, 20, new Set([bus.id]));
    expect(only.map((i) => i.word.surface)).toEqual(['bus']);
    expect(await getPracticeItems(db, 2)).toHaveLength(2);
  });

  it('ignores suspended cards when telling the next due time', async () => {
    const week = await add(db, 'week', 1);
    await answer(db, 'week', 4, morning);
    await setWordSuspended(db, week.id, true);
    expect(await nextDueTime(db)).toBeNull();
  });

  it('keeps suspension through a backup', async () => {
    const week = await add(db, 'week', 1);
    await answer(db, 'week', 4, morning);
    await setWordSuspended(db, week.id, true);
    const file = createBackup(await listWords(db), [], morning, await listCardsByWord(db));

    const other = createMemoryDriver();
    await migrate(other);
    await importWords(other, parseBackup(file).words);
    const [restored] = await listWords(other);
    expect((await listWordProgress(other)).get(restored.id)?.status).toBe('suspended');
  });
});

describe('review settings', () => {
  it('returns defaults, saves changes and ignores damaged values', async () => {
    const db = createMemoryDriver();
    await migrate(db);
    expect(await loadReviewSettings(db)).toEqual(DEFAULT_REVIEW_SETTINGS);

    await saveReviewSettings(db, {
      newPerDay: 10,
      reminderOn: true,
      reminderHour: 7,
      haptics: false,
    });
    expect(await loadReviewSettings(db)).toEqual({
      ...DEFAULT_REVIEW_SETTINGS,
      newPerDay: 10,
      reminderOn: true,
      reminderHour: 7,
      haptics: false,
    });

    await setSetting(db, 'review.newPerDay', 'many');
    await setSetting(db, 'reminder.hour', '99');
    const loaded = await loadReviewSettings(db);
    expect(loaded.newPerDay).toBe(DEFAULT_REVIEW_SETTINGS.newPerDay);
    expect(loaded.reminderHour).toBe(DEFAULT_REVIEW_SETTINGS.reminderHour);
  });
});
