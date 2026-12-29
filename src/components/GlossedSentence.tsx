import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import type { Peek } from '@/content/meaning';
import type { Span } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';
import { BLANK } from '@/review/present';

import { readingFont, spacing, useThemed, type Palette } from './theme';

interface Props {
  sentence: string;
  /** The saved word or phrase: marked. */
  spans: Span[];
  /** Parts shown as a blank instead of their words. */
  blanks?: Span[];
  /**
   * What a tapped word means: lines to show, an empty list when nothing is
   * known, or null when the word must not be explained now.
   */
  lookup: (wordIndex: number, text: string) => Peek[] | null;
  /** The meanings come from other sentences; say so under them. */
  elsewhere?: boolean;
  style?: StyleProp<TextStyle>;
  /** Changes when the user touches beside the sentence: the looked-up word is shut. */
  closeSignal?: number;
}

const within = (start: number, end: number, spans: Span[]) =>
  spans.find(([from, to]) => start >= from && end <= to);

/**
 * A sentence with the saved word marked, in which the other words can be
 * tapped for their meaning: one of them may be the word in the way.
 */
export function GlossedSentence({
  sentence,
  spans,
  blanks = [],
  lookup,
  elsewhere,
  style,
  closeSignal,
}: Props) {
  const { styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const [peek, setPeek] = useState<{ at: number; lines: Peek[] } | null>(null);
  const [seenSignal, setSeenSignal] = useState(closeSignal);
  if (seenSignal !== closeSignal) {
    setSeenSignal(closeSignal);
    setPeek(null);
  }
  const drawn = new Set<Span>();
  return (
    <>
      <Text style={style}>
        {tokenize(sentence).map((token, index) => {
          const blank = within(token.start, token.end, blanks);
          if (blank) {
            // One blank for the whole part, however many words it hides.
            if (!token.isWord || drawn.has(blank)) return null;
            drawn.add(blank);
            return (
              <Text key={index} style={styles.highlight}>
                {BLANK}
              </Text>
            );
          }
          if (!token.isWord) {
            // The space inside a marked phrase is marked too: one piece, not word by word.
            return within(token.start, token.end, spans) ? (
              <Text key={index} style={styles.highlight}>
                {token.text}
              </Text>
            ) : (
              token.text
            );
          }
          const marked = within(token.start, token.end, spans) !== undefined;
          return (
            <Text
              key={index}
              style={[marked && styles.highlight, peek?.at === token.wordIndex && styles.peeked]}
              onPress={() => {
                if (peek?.at === token.wordIndex) return setPeek(null);
                const lines = lookup(token.wordIndex, token.text);
                if (lines) setPeek({ at: token.wordIndex, lines });
              }}
              suppressHighlighting
            >
              {token.text}
            </Text>
          );
        })}
      </Text>
      {peek?.lines.map((line, index) => (
        <Text key={index} style={styles.meaning}>
          <Text style={styles.word}>{line.word}</Text>
          {`  ${line.meaning}`}
          {line.base ? `  (${line.base})` : ''}
        </Text>
      ))}
      {peek && peek.lines.length === 0 && <Text style={styles.note}>{t('review.peekNone')}</Text>}
      {peek && peek.lines.length > 0 && elsewhere && (
        <Text style={styles.note}>{t('review.peekElsewhere')}</Text>
      )}
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    highlight: { backgroundColor: colors.saved, fontWeight: '600' },
    // A looked-up word is marked like a chosen one in the reader, not like a link.
    peeked: { backgroundColor: colors.selected },
    meaning: { marginTop: spacing.sm, fontSize: 15, color: colors.text },
    word: { fontFamily: readingFont, fontWeight: '700' },
    note: { marginTop: spacing.xs, fontSize: 13, color: colors.muted },
  });
