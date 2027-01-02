import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { COVER_LABEL, COVER_LABEL_INK, coverInk, coverTone, seedOf } from './coverTones';
import { readingFont, useThemed, type Palette } from './theme';

/**
 * The cover of a book: its own picture (designed for the book, 600 x 870),
 * or, for a book without one, a cover set in type like a cloth binding (the
 * owner chose it from drawn proposals, 2027-01-01): one of twenty colours,
 * a fine grain and a sheen over it, a darker spine at the left, a thin frame,
 * and a paper label with the title and the author in spaced capitals. `tone` is the book's number; without it the title decides.
 */
export function BookCover({
  title,
  author,
  width,
  image,
  tone,
}: {
  title: string;
  author: string;
  width: number;
  image?: ImageSourcePropType;
  tone?: number;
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
  const cloth = coverTone(tone ?? seedOf(title));
  const ink = coverInk(cloth);
  // About nine capitals fit on a line of the label: a title with a longer word
  // is set smaller, so that the word is not cut in two.
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  const size = unit * Math.min(1, Math.max(0.7, 9.3 / longest));
  return (
    <View
      style={[styles.cover, { width, height: width * 1.45, backgroundColor: cloth }]}
      accessibilityLabel={`${title}, ${author}`}
    >
      <Image source={CLOTH} resizeMode="repeat" style={styles.grain} />
      <View style={styles.sheen} />
      <View style={[styles.spine, { width: 9 * unit }]} />
      <View
        style={[
          styles.frame,
          {
            borderColor: ink,
            left: 16 * unit,
            right: 7 * unit,
            top: 7 * unit,
            bottom: 7 * unit,
            padding: 5 * unit,
          },
        ]}
      >
        <View style={[styles.label, { padding: 2.5 * unit }]}>
          <View style={[styles.labelFrame, { padding: 5 * unit, paddingVertical: 9 * unit }]}>
            <Text
              style={[
                styles.title,
                { fontSize: 8.5 * size, lineHeight: 12.5 * size, letterSpacing: 1.6 * size },
              ]}
              numberOfLines={6}
              adjustsFontSizeToFit
              // A long title shrinks to fit, but never to the size of the author's name.
              minimumFontScale={0.85}
              allowFontScaling={false}
            >
              {title.toUpperCase()}
            </Text>
            {author !== '' && (
              <>
                <View style={[styles.rule, { width: 15 * unit, marginVertical: 6 * unit }]} />
                <Text
                  style={[
                    styles.author,
                    { fontSize: 4.8 * unit, lineHeight: 7.2 * unit, letterSpacing: 0.9 * unit },
                  ]}
                  numberOfLines={2}
                  allowFontScaling={false}
                >
                  {author.toUpperCase()}
                </Text>
              </>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

// A tile of fine grain, laid over the cover's colour like the weave of cloth.
const CLOTH = require('../../assets/cover-cloth.png') as ImageSourcePropType;

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    cover: {
      borderRadius: 3,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    // The hairline keeps a dark cover apart from the dark theme's page.
    picture: {
      borderRadius: 3,
      backgroundColor: colors.inset,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    grain: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
    sheen: {
      position: 'absolute',
      left: 0,
      top: 0,
      right: 0,
      bottom: 0,
      backgroundImage: `linear-gradient(120deg, ${colors.sheenLight}, transparent 42%, ${colors.sheenDark})`,
    },
    spine: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.spine },
    frame: {
      position: 'absolute',
      borderWidth: StyleSheet.hairlineWidth,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // A paper label on the cloth: the lettering is plain on every colour.
    label: { alignSelf: 'stretch', backgroundColor: COVER_LABEL },
    labelFrame: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: COVER_LABEL_INK,
      alignItems: 'center',
    },
    title: { fontFamily: readingFont, textAlign: 'center', color: COVER_LABEL_INK },
    rule: { height: StyleSheet.hairlineWidth, backgroundColor: COVER_LABEL_INK },
    author: { fontFamily: readingFont, textAlign: 'center', color: COVER_LABEL_INK },
  });
