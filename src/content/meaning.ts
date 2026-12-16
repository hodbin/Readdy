import type { SavedWord } from '@/db/savedWords';
import { wordIndexesOfEntry } from '@/reader/saved';
import { tokenize } from '@/reader/tokenize';

import { lookupSelection, type SentenceGloss } from './glossary';
import { ALL_TEXTS } from './index';
import type { ReadingText } from './types';

type GlossIndex = Map<string, Map<string, SentenceGloss>>;

function buildIndex(texts: ReadingText[]): GlossIndex {
  const index: GlossIndex = new Map();
  for (const text of texts) {
    if (!text.glossary) continue;
    const bySentence = new Map<string, SentenceGloss>();
    if (text.titleGloss) bySentence.set(text.title, text.titleGloss);
    text.paragraphs.forEach((paragraph, p) =>
      paragraph.forEach((sentence, s) => {
        const gloss = text.glossary?.[p]?.[s];
        if (gloss) bySentence.set(sentence, gloss);
      }),
    );
    index.set(text.id, bySentence);
  }
  return index;
}

let appIndex: GlossIndex | null = null;

type Entry = Pick<SavedWord, 'sentence' | 'spans' | 'sourceTextId'>;

/**
 * The prepared Turkish meaning of a saved entry: set when it was saved from an
 * in-app text and is exactly one word or one marked unit of its sentence.
 * Anything else has no prepared meaning; the app does not make one up.
 */
export function preparedMeaning(entry: Entry, texts?: ReadingText[]): string | null {
  if (!entry.sourceTextId) return null;
  const index = texts ? buildIndex(texts) : (appIndex ??= buildIndex(ALL_TEXTS));
  const gloss = index.get(entry.sourceTextId)?.get(entry.sentence);
  if (!gloss) return null;
  const found = lookupSelection(
    gloss,
    wordIndexesOfEntry(entry as SavedWord, tokenize(entry.sentence)),
  );
  if (found?.kind === 'word') return found.tr;
  if (found?.kind === 'unit') return found.unit.tr;
  return null;
}

/**
 * A prepared meaning as it may be shown while the word is still being asked.
 * Bracketed remarks can name the English word ("durdu (stand)"), so they are
 * dropped; a meaning that is nothing but a remark keeps it with the
 * sentence's own words blanked ("(… …: uyandırmak)").
 */
export function withoutAnswer(meaning: string, sentence: string): string {
  const plain = meaning
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
  if (plain) return plain;
  const words = new Set(
    tokenize(sentence)
      .filter((token) => token.isWord)
      .map((token) => token.text.toLowerCase()),
  );
  return tokenize(meaning)
    .map((token) => (token.isWord && words.has(token.text.toLowerCase()) ? '…' : token.text))
    .join('');
}

/** The meaning to ask with: the user's note as it is, else the prepared one made safe. */
export function quizMeaning(entry: Entry & Pick<SavedWord, 'note'>): string | null {
  if (entry.note?.trim()) return entry.note;
  const prepared = preparedMeaning(entry);
  return prepared ? withoutAnswer(prepared, entry.sentence) : null;
}

/** What the entry means to the user: their own note first, else the prepared meaning. */
export function meaningOf(entry: Entry & Pick<SavedWord, 'note'>): string | null {
  return entry.note?.trim() ? entry.note : preparedMeaning(entry);
}
