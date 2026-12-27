/** What the home tab works out from the user's reading: which book to offer. */

interface BookLike {
  id: string;
  level: string;
  chapters: readonly string[];
}

export interface BookProgress<T> {
  book: T;
  /** Chapters marked read. */
  read: number;
  /** The first chapter not yet read; null when the book is finished. */
  next: string | null;
  /** When one of its chapters was last opened. */
  openedAt: number | null;
}

export function bookProgress<T extends BookLike>(
  book: T,
  isRead: (chapterId: string) => boolean,
  openedAt: (chapterId: string) => number | undefined,
): BookProgress<T> {
  const times = book.chapters.map(openedAt).filter((time): time is number => time !== undefined);
  return {
    book,
    read: book.chapters.filter(isRead).length,
    next: book.chapters.find((id) => !isRead(id)) ?? null,
    openedAt: times.length > 0 ? Math.max(...times) : null,
  };
}

/**
 * The book to offer: the unfinished one opened last; when none is begun the
 * first of the user's level, else the first there is. Never a finished one.
 */
export function pickBook<T extends BookLike>(
  books: readonly T[],
  level: string | null,
  isRead: (chapterId: string) => boolean,
  openedAt: (chapterId: string) => number | undefined,
): BookProgress<T> | null {
  const open = books
    .map((book) => bookProgress(book, isRead, openedAt))
    .filter((progress) => progress.next !== null);
  const begun = open
    .filter((progress) => progress.read > 0 || progress.openedAt !== null)
    .sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0));
  return begun[0] ?? open.find((progress) => progress.book.level === level) ?? open[0] ?? null;
}
