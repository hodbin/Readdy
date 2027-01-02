import type { DbDriver } from './driver';

export interface Migration {
  version: number;
  sql: string;
}

/**
 * Ordered schema migrations. Never edit one that has shipped; append a new one.
 * The current version is stored in PRAGMA user_version.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE saved_words (
        id             INTEGER PRIMARY KEY,
        surface        TEXT NOT NULL,
        normalized     TEXT NOT NULL,
        sentence       TEXT NOT NULL,
        spans          TEXT NOT NULL,
        source_type    TEXT NOT NULL CHECK (source_type IN ('text', 'manual', 'camera')),
        source_text_id TEXT,
        source_label   TEXT,
        note           TEXT,
        created_at     INTEGER NOT NULL,
        UNIQUE (normalized, sentence)
      );
      CREATE INDEX idx_saved_words_created_at ON saved_words (created_at);
      CREATE INDEX idx_saved_words_source_text ON saved_words (source_text_id);
    `,
  },
  {
    version: 2,
    sql: `
      CREATE TABLE settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE text_progress (
        text_id TEXT PRIMARY KEY,
        read_at INTEGER NOT NULL
      );
    `,
  },
  {
    version: 3,
    sql: `
      CREATE TABLE review_cards (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        word_id        INTEGER NOT NULL,
        direction      TEXT NOT NULL CHECK (direction IN ('recognize', 'recall')),
        due            INTEGER NOT NULL,
        stability      REAL NOT NULL DEFAULT 0,
        difficulty     REAL NOT NULL DEFAULT 0,
        elapsed_days   REAL NOT NULL DEFAULT 0,
        scheduled_days REAL NOT NULL DEFAULT 0,
        learning_steps INTEGER NOT NULL DEFAULT 0,
        reps           INTEGER NOT NULL DEFAULT 0,
        lapses         INTEGER NOT NULL DEFAULT 0,
        state          INTEGER NOT NULL DEFAULT 0 CHECK (state IN (0, 1, 2, 3)),
        last_review    INTEGER,
        UNIQUE (word_id, direction)
      );
      CREATE INDEX idx_review_cards_due ON review_cards (due);
      CREATE TABLE review_log (
        id             INTEGER PRIMARY KEY,
        card_id        INTEGER NOT NULL,
        grade          INTEGER NOT NULL CHECK (grade IN (1, 2, 3, 4)),
        state_before   INTEGER NOT NULL,
        scheduled_days REAL NOT NULL,
        reviewed_at    INTEGER NOT NULL
      );
      CREATE INDEX idx_review_log_reviewed_at ON review_log (reviewed_at);
    `,
  },
  {
    version: 4,
    sql: `
      ALTER TABLE review_cards ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    // Pages of the user's own book read by the camera; content is the JSON
    // list of paragraphs, each a list of sentences.
    version: 5,
    sql: `
      CREATE TABLE scanned_pages (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        label      TEXT NOT NULL DEFAULT '',
        content    TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_scanned_pages_created_at ON scanned_pages (created_at);
    `,
  },
  {
    // Texts the user brought in (pasted, .txt, a chapter of an EPUB). Ids are
    // never reused (AUTOINCREMENT): saved words point to a text as "own-<id>".
    version: 6,
    sql: `
      CREATE TABLE own_texts (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        title      TEXT NOT NULL,
        origin     TEXT NOT NULL CHECK (origin IN ('paste', 'txt', 'epub')),
        content    TEXT NOT NULL,
        word_count INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    // Word and PDF files join the kinds of own text. SQLite cannot change a
    // CHECK, so the table is rebuilt; the id counter is carried over so that
    // the id of a deleted text is still never given out again.
    version: 7,
    sql: `
      CREATE TABLE own_texts_new (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        title      TEXT NOT NULL,
        origin     TEXT NOT NULL CHECK (origin IN ('paste', 'txt', 'epub', 'docx', 'pdf')),
        content    TEXT NOT NULL,
        word_count INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      INSERT INTO own_texts_new (id, title, origin, content, word_count, created_at)
        SELECT id, title, origin, content, word_count, created_at FROM own_texts;
      DELETE FROM sqlite_sequence WHERE name = 'own_texts_new';
      INSERT INTO sqlite_sequence (name, seq)
        SELECT 'own_texts_new', seq FROM sqlite_sequence WHERE name = 'own_texts';
      DROP TABLE own_texts;
      ALTER TABLE own_texts_new RENAME TO own_texts;
    `,
  },
  {
    // An own text may carry explanations (analysis and meanings, as JSON),
    // and one that arrives with them is a kind of its own. The table is
    // rebuilt once more, now without a CHECK on the kind (the repository
    // guards it), and the id counter is carried over as before.
    version: 8,
    sql: `
      CREATE TABLE own_texts_new (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        title        TEXT NOT NULL,
        origin       TEXT NOT NULL,
        content      TEXT NOT NULL,
        word_count   INTEGER NOT NULL,
        created_at   INTEGER NOT NULL,
        explanations TEXT
      );
      INSERT INTO own_texts_new (id, title, origin, content, word_count, created_at)
        SELECT id, title, origin, content, word_count, created_at FROM own_texts;
      DELETE FROM sqlite_sequence WHERE name = 'own_texts_new';
      INSERT INTO sqlite_sequence (name, seq)
        SELECT 'own_texts_new', seq FROM sqlite_sequence WHERE name = 'own_texts';
      DROP TABLE own_texts;
      ALTER TABLE own_texts_new RENAME TO own_texts;
    `,
  },
  {
    // Where the user stopped reading a text, so that it opens there again.
    version: 9,
    sql: `
      CREATE TABLE reading_positions (
        text_id    TEXT PRIMARY KEY,
        paragraph  INTEGER NOT NULL,
        chunk      INTEGER NOT NULL,
        fraction   REAL NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    // The figures and tables of an own text: where each stands and which
    // part of which page it shows (the pictures are files on the device).
    version: 10,
    sql: `ALTER TABLE own_texts ADD COLUMN figures TEXT;`,
  },
  {
    // What each paragraph of an own text is, one letter each: running text
    // (p), heading (h), caption (c), small print (s). NULL: all running text.
    version: 11,
    sql: `ALTER TABLE own_texts ADD COLUMN kinds TEXT;`,
  },
  {
    // Every finished run through the questions of a text, kept as statistics.
    version: 12,
    sql: `
      CREATE TABLE quiz_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text_id TEXT NOT NULL,
        taken_at INTEGER NOT NULL,
        right_count INTEGER NOT NULL,
        asked INTEGER NOT NULL
      );
      CREATE INDEX quiz_results_text ON quiz_results (text_id, taken_at);
    `,
  },
  {
    // A place the user marked by hand in a text: one a text, beside the
    // place the reader keeps by itself.
    version: 13,
    sql: `
      CREATE TABLE bookmarks (
        text_id    TEXT PRIMARY KEY,
        paragraph  INTEGER NOT NULL,
        chunk      INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    // A text may have several bookmarks, each with a number of its own and,
    // if the user gave one, a name. The one a text had becomes its first.
    version: 14,
    sql: `
      CREATE TABLE bookmark_list (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        text_id    TEXT NOT NULL,
        number     INTEGER NOT NULL,
        name       TEXT,
        paragraph  INTEGER NOT NULL,
        chunk      INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      INSERT INTO bookmark_list (text_id, number, paragraph, chunk, created_at)
        SELECT text_id, 1, paragraph, chunk, created_at FROM bookmarks;
      DROP TABLE bookmarks;
      CREATE INDEX bookmark_list_text ON bookmark_list (text_id);
    `,
  },
  {
    // A book of the user's own: its chapters are own texts that point to it
    // and keep their order in it.
    version: 15,
    sql: `
      CREATE TABLE own_books (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        title      TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      ALTER TABLE own_texts ADD COLUMN book_id INTEGER;
      ALTER TABLE own_texts ADD COLUMN book_order INTEGER;
      CREATE INDEX own_texts_book ON own_texts (book_id, book_order);
    `,
  },
  {
    // What the file says of a book of the user's own: its author and the
    // name of the file its cover picture was kept in.
    version: 16,
    sql: `
      ALTER TABLE own_books ADD COLUMN author TEXT;
      ALTER TABLE own_books ADD COLUMN cover TEXT;
    `,
  },
  {
    // Words of a text the user marked with a highlighter: a run of words of
    // one sentence, its colour, and a note of the user's own if there is one.
    version: 17,
    sql: `
      CREATE TABLE highlights (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        text_id    TEXT NOT NULL,
        paragraph  INTEGER NOT NULL,
        sentence   INTEGER NOT NULL,
        from_word  INTEGER NOT NULL,
        to_word    INTEGER NOT NULL,
        color      TEXT NOT NULL,
        note       TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX highlights_text ON highlights (text_id);
    `,
  },
];

export async function getSchemaVersion(db: DbDriver): Promise<number> {
  const row = await db.getFirst<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/** Applies every migration newer than the database's version. Returns the new version. */
export async function migrate(db: DbDriver, migrations: Migration[] = MIGRATIONS): Promise<number> {
  let current = await getSchemaVersion(db);
  for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
    if (migration.version <= current) continue;
    await db.transaction(async () => {
      await db.exec(migration.sql);
      // PRAGMA does not accept bound parameters; version is a trusted integer.
      await db.exec(`PRAGMA user_version = ${Math.trunc(migration.version)}`);
    });
    current = migration.version;
  }
  return current;
}
