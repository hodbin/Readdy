import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { readingFont, useThemed, type Palette } from './theme';

/**
 * The cover of a book: its own picture (designed for the book, 600 x 870),
 * or, for a book without one, a cover set in type like a plain cloth
 * binding: title, a rule, the author.
 */
export function BookCover({
  title,
  author,
  width,
  image,
}: {
  title: string;
  author: string;
  width: number;
  image?: ImageSourcePropType;
}) {
  const { styles } = useThemed(makeStyles);
  const unit = width / 120;
  if (image !== undefined) {
    return (
      <Image
        source={image}
        style={[styles.picture, { width, height: width * 1.45 }]}
        accessibilityLabel={`${title}, ${author}`}
      />
    );
  }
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
    // The hairline keeps a dark cover apart from the dark theme's page.
    picture: {
      borderRadius: 3,
      backgroundColor: colors.inset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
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
