import { useState } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import type { SentenceGloss } from '@/content/glossary';
import type { Span } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';

import { readingFont, spacing, useThemed, type Palette } from './theme';

interface Props {
  sentence: string;
  spans: Span[];
  gloss: SentenceGloss;
  style?: StyleProp<TextStyle>;
}

/**
 * A sentence with the saved word marked, in which every word can be tapped
 * for its meaning. Shown once a card is answered, when the other words of
 * the sentence may be the ones in the way.
 */
export function GlossedSentence({ sentence, spans, gloss, style }: Props) {
  const { styles } = useThemed(makeStyles);
  const [peek, setPeek] = useState<number | null>(null);
  const word = peek === null ? null : gloss.words[peek];
  return (
    <>
      <Text style={style}>
        {tokenize(sentence).map((token, index) => {
          if (!token.isWord) return token.text;
          const marked = spans.some(([start, end]) => token.start >= start && token.end <= end);
          return (
            <Text
              key={index}
              style={[marked && styles.highlight, peek === token.wordIndex && styles.peeked]}
              onPress={() => setPeek(peek === token.wordIndex ? null : token.wordIndex)}
              suppressHighlighting
            >
              {token.text}
            </Text>
          );
        })}
      </Text>
      {word && (
        <Text style={styles.meaning}>
          <Text style={styles.word}>{word.text}</Text>
          {`  ${word.meaning}`}
          {word.lemma && word.baseMeaning !== word.meaning
            ? `  (${word.lemma}: ${word.baseMeaning})`
            : ''}
        </Text>
      )}
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    highlight: { backgroundColor: colors.saved, fontWeight: '600' },
    peeked: { textDecorationLine: 'underline' },
    meaning: { marginTop: spacing.sm, fontSize: 15, color: colors.text },
    word: { fontFamily: readingFont, fontWeight: '700' },
  });
