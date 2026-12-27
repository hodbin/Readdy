import { bookProgress, pickBook } from '../home';

const books = [
  { id: 'wilde', level: 'C1', chapters: ['w1', 'w2'] },
  { id: 'alice', level: 'B2', chapters: ['a1', 'a2', 'a3'] },
  { id: 'wells', level: 'C1', chapters: ['t1'] },
];
const pick = (level: string | null, read: string[], opened: Record<string, number> = {}) =>
  pickBook(
    books,
    level,
    (id) => read.includes(id),
    (id) => opened[id],
  );

describe('pickBook', () => {
  it('offers the first book of the level when none is begun', () => {
    expect(pick('B2', [])?.book.id).toBe('alice');
    expect(pick('C1', [])?.book.id).toBe('wilde');
  });

  it('offers the first book when the level has none or is not known', () => {
    expect(pick('B1', [])?.book.id).toBe('wilde');
    expect(pick(null, [])?.book.id).toBe('wilde');
  });

  it('goes on with the unfinished book opened last', () => {
    const got = pick('C1', ['a1'], { a1: 5, a2: 9, w1: 7 });
    expect(got?.book.id).toBe('alice');
    expect(got?.read).toBe(1);
    expect(got?.next).toBe('a2');
  });

  it('never offers a finished book', () => {
    expect(pick('C1', ['w1', 'w2'], { w2: 9 })?.book.id).toBe('wells');
    expect(pick('C1', ['w1', 'w2', 'a1', 'a2', 'a3', 't1'])).toBeNull();
  });
});

describe('bookProgress', () => {
  it('counts the chapters read and names the next one', () => {
    const progress = bookProgress(
      books[1],
      (id) => id === 'a1' || id === 'a3',
      () => undefined,
    );
    expect(progress).toMatchObject({ read: 2, next: 'a2', openedAt: null });
  });
});
