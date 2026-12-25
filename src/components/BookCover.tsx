import { StyleSheet, Text, View } from 'react-native';

import { readingFont, useThemed, type Palette } from './theme';

/**
 * The cover of a book, set in type like a plain cloth binding: title, a
 * rule, the author. Drawn, not a picture, so that every book has one and
 * nothing has to be fetched.
 */
export function BookCover({
  title,
  author,
  width,
}: {
  title: string;
  author: string;
  width: number;
}) {
  const { styles } = useThemed(makeStyles);
  const unit = width / 120;
  return (
    <View style={[styles.cover, { width, height: width * 1.45, padding: 9 * unit }]}>
      <View style={[styles.frame, { padding: 7 * unit }]}>
        <Text
          style={[styles.title, { fontSize: 15 * unit, lineHeight: 19 * unit }]}
          numberOfLines={5}
          adjustsFontSizeToFit
        >
          {title}
        </Text>
        <View style={[styles.rule, { width: 22 * unit, marginVertical: 8 * unit }]} />
        <Text style={[styles.author, { fontSize: 9.5 * unit }]} numberOfLines={2}>
          {author}
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    cover: { backgroundColor: colors.primary, borderRadius: 3 },
    frame: {
      flex: 1,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.onPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { color: colors.onPrimary, fontFamily: readingFont, textAlign: 'center' },
    rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.onPrimary },
    author: {
      color: colors.onPrimary,
      textAlign: 'center',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
  });
