import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { splitBySpans, type Span } from '@/reader/selection';

import { useThemed, type Palette } from './theme';

interface Props {
  sentence: string;
  spans: Span[];
  style?: StyleProp<TextStyle>;
}

/** A sentence with the saved word or phrase marked. */
export function HighlightedSentence({ sentence, spans, style }: Props) {
  const { styles } = useThemed(makeStyles);
  return (
    <Text style={style}>
      {splitBySpans(sentence, spans).map((piece, index) =>
        piece.highlighted ? (
          <Text key={index} style={styles.highlight}>
            {piece.text}
          </Text>
        ) : (
          piece.text
        ),
      )}
    </Text>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    highlight: { backgroundColor: colors.saved, fontWeight: '600' },
  });
