import { createBackup, parseBackup } from '@/backup/backupFile';
import { createScheduler } from '@/review/scheduler';

import type { DbDriver } from '../driver';
import { migrate } from '../migrations';
import {
  ensureCards,
  getPracticeItems,
  getReviewQueue,
  listCardsByWord,
  nextDueTime,
  recordReview,
} from '../reviewCards';
import { deleteWord, importWords, listWords, saveWord, updateNote } from '../savedWords';
import { createMemoryDriver } from '../testing/memoryDriver';

const scheduler = createScheduler({ fuzz: false });
const DAY = 86_400_000;
const morning = new Date(2026, 11, 16, 9, 0).getTime();

async function add(db: DbDriver, word: string, note: string | null, at: number) {
  const { word: saved } = await saveWord(
    db,
    {
      surface: word,
      normalized: word,
      sentence: `A ${word} here.`,
      spans: [[2, 2 + word.length]],
      sourceType: 'manual',
      note,
    },
    at,
  );
  return saved;
}

const describeQueue = async (db: DbDriver, now: number) =>
  (await getReviewQueue(db, now)).map(({ card, word }) => `${word.surface}:${card.direction}`);

describe('review cards', () => {
  let db: DbDriver;

  beforeEach(async () => {
    db = createMemoryDriver();
    await migrate(db);
  });

  it('makes a recognize card for every entry and a recall card only with a note', async () => {
    await add(db, 'week', 'hafta', 1);
    const bare = await add(db, 'bus', null, 2);
    expect(await ensureCards(db)).toBe(3);
    expect(await ensureCards(db)).toBe(0);

    await updateNote(db, bare.id, 'otobüs');
    expect(await ensureCards(db)).toBe(1);
    const cards = await listCardsByWord(db);
    expect(cards.get(bare.id)?.map((c) => c.direction)).toEqual(['recognize', 'recall']);
  });

  it('copes with the tab bar and a screen asking at the same moment', async () => {
    const word = await add(db, 'week', 'hafta', 1);
    const [first, second] = await Promise.all([
      getReviewQueue(db, morning),
      getReviewQueue(db, morning),
    ]);
    expect(first).toEqual(second);
    expect(await ensureCards(db)).toBe(0);

    // Two transactions started together run one after the other.
    const [card] = first;
    const next = scheduler.rate(card.card.state, 3, morning);
    await Promise.all([
      recordReview(db, card.card, 3, next, morning),
      importWords(db, [{ ...word, surface: 'bus', normalized: 'bus' }]),
    ]);
    expect(await db.getAll('SELECT id FROM review_log')).toHaveLength(1);
    expect(await listWords(db)).toHaveLength(2);
  });

  it('queues new words oldest first, one direction per word', async () => {
    await add(db, 'bus', 'otobüs', 2000);
    await add(db, 'week', 'hafta', 1000);
    expect(await describeQueue(db, morning)).toEqual(['week:recognize', 'bus:recognize']);
  });

  it('reschedules an answered card, logs it and brings it back when due', async () => {
    await add(db, 'week', null, 1);
    const [item] = await getReviewQueue(db, morning);
    const next = scheduler.rate(item.card.state, 4, morning);
    await recordReview(db, item.card, 4, next, morning);

    expect(await getReviewQueue(db, morning + 60_000)).toEqual([]);
    expect(await nextDueTime(db)).toBe(next.due);
    const again = await getReviewQueue(db, next.due);
    expect(again).toHaveLength(1);
    expect(again[0].card.state).toEqual(next);
    const log = await db.getAll('SELECT card_id, grade, state_before, reviewed_at FROM review_log');
    expect(log).toEqual([
      { card_id: item.card.id, grade: 4, state_before: 0, reviewed_at: morning },
    ]);
  });

  it('shows the other direction on a later day, not the same day', async () => {
    await add(db, 'week', 'hafta', 1);
    const [item] = await getReviewQueue(db, morning);
    await recordReview(db, item.card, 4, scheduler.rate(item.card.state, 4, morning), morning);
    expect(await describeQueue(db, morning + 3_600_000)).toEqual([]);
    expect(await describeQueue(db, morning + DAY)).toEqual(['week:recall']);
  });

  it('does not ask a recall card after its note was removed', async () => {
    const word = await add(db, 'week', 'hafta', 1);
    const [item] = await getReviewQueue(db, morning);
    await recordReview(db, item.card, 4, scheduler.rate(item.card.state, 4, morning), morning);
    await updateNote(db, word.id, null);
    expect(await describeQueue(db, morning + DAY)).toEqual([]);
  });

  it('limits new cards per day across sessions', async () => {
    for (let i = 0; i < 25; i++) await add(db, `word${i}`, null, i);
    const first = await getReviewQueue(db, morning);
    expect(first).toHaveLength(20);
    for (const { card } of first.slice(0, 5)) {
      await recordReview(db, card, 4, scheduler.rate(card.state, 4, morning), morning);
    }
    expect(await getReviewQueue(db, morning + 1000)).toHaveLength(15);
    expect(await getReviewQueue(db, morning + DAY)).toHaveLength(20);
  });

  it('offers practice when nothing is due, weakest first, without changing schedules', async () => {
    await add(db, 'week', 'hafta', 1);
    await add(db, 'bus', null, 2);
    await add(db, 'road', 'yol', 3);
    const queue = await getReviewQueue(db, morning);
    const grades = { week: 4, bus: 3 } as const;
    for (const { card, word } of queue) {
      const grade = grades[word.surface as keyof typeof grades];
      if (grade)
        await recordReview(db, card, grade, scheduler.rate(card.state, grade, morning), morning);
    }
    const before = await listCardsByWord(db);
    const practice = await getPracticeItems(db);
    // bus is due in minutes, week in days; road was never seen. One card per word.
    expect(practice.map(({ word }) => word.surface)).toEqual(['bus', 'week', 'road']);
    expect(await getPracticeItems(db, 2)).toHaveLength(2);
    expect(await listCardsByWord(db)).toEqual(before);
  });

  it('refuses to record a review for a card that is gone, and logs nothing', async () => {
    const word = await add(db, 'week', null, 1);
    const [item] = await getReviewQueue(db, morning);
    await deleteWord(db, word.id);
    await expect(
      recordReview(db, item.card, 3, scheduler.rate(item.card.state, 3, morning), morning),
    ).rejects.toThrow();
    expect(await db.getAll('SELECT * FROM review_log')).toEqual([]);
  });

  it('removes the cards with the word, so a later word never inherits them', async () => {
    const old = await add(db, 'week', 'hafta', 1);
    const [item] = await getReviewQueue(db, morning);
    await recordReview(db, item.card, 4, scheduler.rate(item.card.state, 4, morning), morning);
    await deleteWord(db, old.id);
    expect(await db.getAll('SELECT * FROM review_cards')).toEqual([]);

    const fresh = await add(db, 'bus', null, 2);
    expect(fresh.id).toBe(old.id);
    const queue = await getReviewQueue(db, morning + DAY);
    expect(queue.map(({ card }) => card.state.reps)).toEqual([0]);
  });

  it('carries review progress through a backup, without touching existing progress', async () => {
    await add(db, 'week', 'hafta', 1);
    const [item] = await getReviewQueue(db, morning);
    const learned = scheduler.rate(item.card.state, 4, morning);
    await recordReview(db, item.card, 4, learned, morning);
    const file = createBackup(await listWords(db), [], morning, await listCardsByWord(db));

    const other = createMemoryDriver();
    await migrate(other);
    await importWords(other, parseBackup(file).words);
    const restored = [...(await listCardsByWord(other)).values()][0];
    expect(restored.find((c) => c.direction === 'recognize')?.state).toEqual(learned);
    expect(restored.find((c) => c.direction === 'recall')?.state.phase).toBe(0);

    // Restoring over the original changes nothing there.
    const later = scheduler.rate(learned, 3, learned.due);
    const [due] = await getReviewQueue(db, learned.due);
    await recordReview(db, due.card, 3, later, learned.due);
    await importWords(db, parseBackup(file).words);
    const kept = [...(await listCardsByWord(db)).values()][0];
    expect(kept.find((c) => c.direction === 'recognize')?.state).toEqual(later);
  });

  it('reads a format 1 backup, which has no cards', () => {
    const old = JSON.stringify({
      app: 'readdy',
      format: 1,
      exportedAt: 5,
      words: [
        {
          surface: 'week',
          normalized: 'week',
          sentence: 'A week.',
          spans: [[2, 6]],
          sourceType: 'manual',
          createdAt: 1,
        },
      ],
    });
    expect(parseBackup(old).words[0].cards).toEqual([]);
  });

  it('rejects a backup with a damaged card', () => {
    const file = JSON.parse(createBackup([], [], 0));
    file.words = [
      {
        surface: 'week',
        normalized: 'week',
        sentence: 'A week.',
        spans: [[2, 6]],
        sourceType: 'manual',
        createdAt: 1,
        cards: [{ direction: 'recognize', state: { due: 'soon' } }],
      },
    ];
    expect(() => parseBackup(JSON.stringify(file))).toThrow();
  });
});
