import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { COVER_LABEL, COVER_LABEL_INK, coverInk, coverTone, seedOf } from './coverTones';
import { BRAND_COVERS } from '../../content/brand';
import { MUSEUM_COVERS } from '../../content/museum';
import { NATURE_COVERS } from '../../content/nature';
import { WINTER_COVERS } from '../../content/winter';
import { useDisplayFont } from './displayFont';
import { readingFont, useTheme, useThemed, type Palette } from './theme';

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
  book,
  year,
}: {
  title: string;
  author: string;
  width: number;
  image?: ImageSourcePropType;
  tone?: number;
  /** The id of a book of the app: a design may have a cover of its own for it. */
  book?: string;
  year?: number;
}) {
  const { styles } = useThemed(makeStyles);
  const { design } = useTheme();
  const display = useDisplayFont();
  const unit = width / 120;
  const photo = design === 'brand' && book !== undefined ? BRAND_COVERS[book] : undefined;
  if (photo !== undefined && book !== undefined) {
    // The brand design: a photograph over the title, on cream, beige or brown.
    const number = Object.keys(BRAND_COVERS).indexOf(book);
    const [ground, ink] = CARDS[number % CARDS.length];
    const small = width < 100;
    const short = title
      .replace(/ and Other (Tales|Stories)$/, '')
      .replace(/^The Adventures of /, '')
      .toUpperCase();
    return (
      <View
        style={[
          styles.card,
          { width, height: width * 1.45, backgroundColor: ground, padding: 6 * unit },
        ]}
        accessibilityLabel={`${title}, ${author}`}
      >
        <Image source={photo} style={styles.painting} />
        {!small && (
          <Text
            style={[
              styles.cardNote,
              { color: ink, fontSize: 5.4 * unit, letterSpacing: 1.2 * unit, marginTop: 6 * unit },
            ]}
            allowFontScaling={false}
          >
            {`Nº ${String(number + 1).padStart(2, '0')}`}
          </Text>
        )}
        <Text
          style={{
            color: ink,
            fontFamily: display,
            fontSize: (small ? 11 : 11.5) * unit,
            lineHeight: (small ? 12.5 : 12.5) * unit,
            letterSpacing: 0.4 * unit,
            marginTop: (small ? 5 : 2) * unit,
            height: (small ? 25 : 25) * unit,
          }}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          allowFontScaling={false}
        >
          {short}
        </Text>
        {!small && (
          <Text
            style={[styles.cardAuthor, { color: ink, fontSize: 8.5 * unit, marginTop: 2 * unit }]}
            numberOfLines={1}
            allowFontScaling={false}
          >
            {author}
          </Text>
        )}
      </View>
    );
  }
  const peak = design === 'winter' && book !== undefined ? WINTER_COVERS[book] : undefined;
  if (peak !== undefined && book !== undefined) {
    // The winter design: a photograph over a white panel with the book's
    // number, its title and the author.
    const number = Object.keys(WINTER_COVERS).indexOf(book);
    const small = width < 100;
    return (
      <View
        style={[styles.card, styles.snow, { width, height: width * 1.45 }]}
        accessibilityLabel={`${title}, ${author}`}
      >
        <Image source={peak} style={styles.snowPicture} resizeMode="cover" />
        <View style={{ flex: 1, padding: (small ? 6 : 8) * unit }}>
          {!small && (
            <Text
              style={[styles.snowNote, { fontSize: 5.6 * unit, marginBottom: 2.5 * unit }]}
              allowFontScaling={false}
            >
              {`Nº ${String(number + 1).padStart(2, '0')}`}
            </Text>
          )}
          <Text
            style={{
              color: SNOW_INK,
              fontWeight: '700',
              fontSize: (small ? 10 : 8.8) * unit,
              lineHeight: (small ? 11.5 : 10.4) * unit,
            }}
            numberOfLines={3}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            allowFontScaling={false}
          >
            {title}
          </Text>
          {!small && (
            <Text
              style={[
                styles.snowNote,
                { fontSize: 6.2 * unit, position: 'absolute', left: 8 * unit, bottom: 6 * unit },
              ]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {`by ${author}`}
            </Text>
          )}
        </View>
      </View>
    );
  }
  const landscape = design === 'nature' && book !== undefined ? NATURE_COVERS[book] : undefined;
  if (landscape !== undefined) {
    // The nature design: a landscape over the whole cover, the title and the
    // author on a cream label at its foot.
    const small = width < 100;
    return (
      <View
        style={[styles.card, styles.landscape, { width, height: width * 1.45 }]}
        accessibilityLabel={`${title}, ${author}`}
      >
        <Image source={landscape} style={styles.landscapePicture} resizeMode="cover" />
        <View
          style={[
            styles.landscapeLabel,
            { left: 8 * unit, right: 8 * unit, bottom: 9 * unit, padding: 5 * unit },
          ]}
        >
          <Text
            style={{
              color: LABEL_INK,
              fontFamily: display,
              fontSize: 9.5 * unit,
              lineHeight: 11 * unit,
              letterSpacing: 0.4 * unit,
              textAlign: 'center',
            }}
            numberOfLines={3}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            allowFontScaling={false}
          >
            {title.toUpperCase()}
          </Text>
          {!small && (
            <Text
              style={{
                color: LABEL_INK,
                fontSize: 5.6 * unit,
                letterSpacing: 0.5 * unit,
                marginTop: 4 * unit,
                textAlign: 'center',
              }}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {author}
            </Text>
          )}
        </View>
      </View>
    );
  }
  const painting = design === 'museum' && book !== undefined ? MUSEUM_COVERS[book] : undefined;
  if (painting !== undefined && book !== undefined) {
    // The museum design: a ticket with a painting, in one of five grounds.
    const number = Object.keys(MUSEUM_COVERS).indexOf(book);
    const [ground, ink] = TICKETS[number % TICKETS.length];
    // A small ticket is the painting and the title alone.
    const small = width < 100;
    return (
      <View
        style={[
          styles.ticket,
          { width, height: width * 1.45, backgroundColor: ground, padding: 5 * unit },
          { borderRadius: 9 * unit },
        ]}
        accessibilityLabel={`${title}, ${author}`}
      >
        <Image source={painting} style={[styles.painting, { borderRadius: 6 * unit }]} />
        {!small && (
          <View style={[styles.ticketLine, { marginTop: 5 * unit }]}>
            <Text style={[styles.ticketNote, { color: ink, fontSize: 7 * unit }]}>
              {`Nº ${String(number + 1).padStart(2, '0')}`}
            </Text>
            <View style={[styles.ticketRule, { backgroundColor: ink }]} />
            {year !== undefined && (
              <Text style={[styles.ticketNote, { color: ink, fontSize: 7 * unit }]}>{year}</Text>
            )}
          </View>
        )}
        <Text
          style={[
            styles.ticketTitle,
            {
              color: ink,
              fontFamily: display,
              fontSize: (small ? 11.5 : 10) * unit,
              lineHeight: (small ? 13 : 11.5) * unit,
              letterSpacing: 0.5 * unit,
              marginTop: (small ? 5 : 3) * unit,
              height: (small ? 26 : 23) * unit,
            },
          ]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          allowFontScaling={false}
        >
          {title
            .replace(/ and Other (Tales|Stories)$/, '')
            .replace(/^The Adventures of /, '')
            .toUpperCase()}
        </Text>
        {!small && (
          <>
            <View style={[styles.ticketDots, { borderColor: ink, marginTop: 4 * unit }]} />
            <Text
              style={[
                styles.ticketAuthor,
                {
                  color: ink,
                  fontSize: 5.6 * unit,
                  letterSpacing: 1.1 * unit,
                  marginTop: 4 * unit,
                },
              ]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {author.toUpperCase()}
            </Text>
          </>
        )}
      </View>
    );
  }
  if (image !== undefined) {
    return (
      <Image
        source={image}
        style={[styles.picture, { width, height: width * 1.45 }]}
        accessibilityLabel={`${title}, ${author}`}
      />
    );
  }
  if (design === 'classic') {
    // The main design: a plain binding in dark or light grey, a black spine
    // and a white label. The greys are the cover's own, the same in every look.
    const ground = BINDINGS[(tone ?? seedOf(title)) % BINDINGS.length];
    const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
    const fit = Math.min(1, 9 / longest);
    return (
      <View
        style={[styles.cover, { width, height: width * 1.45, backgroundColor: ground }]}
        accessibilityLabel={`${title}, ${author}`}
      >
        <View style={[styles.bindingSpine, { width: 10 * unit }]} />
        <View
          style={[
            styles.bindingLabel,
            {
              left: 19 * unit,
              right: 9 * unit,
              top: 20 * unit,
              paddingVertical: 8 * unit,
              paddingHorizontal: 4 * unit,
            },
          ]}
        >
          <Text
            style={[
              styles.bindingTitle,
              { fontSize: 11 * unit * fit, lineHeight: 12.5 * unit * fit },
            ]}
            numberOfLines={5}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            allowFontScaling={false}
          >
            {title}
          </Text>
          {author !== '' && (
            <Text
              style={[styles.bindingAuthor, { fontSize: 5.4 * unit, marginTop: 4 * unit }]}
              numberOfLines={2}
              allowFontScaling={false}
            >
              {author}
            </Text>
          )}
        </View>
      </View>
    );
  }
  const cloth = coverTone(tone ?? seedOf(title));
  const ink = coverInk(cloth);
  // A title with a long word is set smaller, so that the word is not cut in
  // two. The label's line is 72 units less the six hairlines around it, which
  // do not shrink with the cover; a wide capital with its spacing takes 8.4.
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  const line = 72 * unit - 6 * StyleSheet.hairlineWidth - 1;
  const size = unit * Math.min(1, Math.max(0.55, line / (longest * 8.4 * unit)));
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

// The main design's bindings, a book taking them in turn, with the spine, the label and its ink.
const BINDINGS = ['#3A3A3A', '#D9D9D6'] as const;
const BINDING = { spine: '#111111', label: '#FFFFFF', ink: '#111111', quiet: '#555555' };

// The grounds of the museum's tickets with their ink: sand, pale grey, brick, olive, brown-black.
// They are the tickets' own and the same in every look.
const TICKETS = [
  ['#B9A273', '#1F1A14'],
  ['#DDD6C8', '#1F1A14'],
  ['#A65F4F', '#1C120E'],
  ['#6F6A4C', '#F3EAD6'],
  ['#2F2A24', '#EAD9B4'],
] as const;

// The ink of the winter design's covers and of their small lines.
const SNOW_INK = '#1F3244';
const SNOW_QUIET = '#4F6A7A';

// The label of the nature design's covers and its ink.
const LABEL = '#F3EDDC';
const LABEL_INK = '#1F2D1F';

// The grounds of the brand design's covers with their ink: cream, beige, brown-black.
const CARDS = [
  ['#F1ECE4', '#2B2623'],
  ['#C9B8A4', '#2B2623'],
  ['#3A322C', '#EFE6D9'],
] as const;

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
    card: { boxShadow: `0 6 12 -6 ${colors.shade}` },
    cardNote: { opacity: 0.7 },
    snow: { overflow: 'hidden', borderRadius: 4, backgroundColor: '#FFFFFF' },
    snowPicture: { width: '100%', height: '58%' },
    snowNote: { fontFamily: readingFont, fontStyle: 'italic', color: SNOW_QUIET },
    landscape: { overflow: 'hidden', borderRadius: 4, backgroundColor: LABEL_INK },
    landscapePicture: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
    landscapeLabel: { position: 'absolute', backgroundColor: LABEL },
    cardAuthor: { fontFamily: readingFont, fontStyle: 'italic', opacity: 0.75 },
    ticket: { boxShadow: `0 6 12 -6 ${colors.shade}` },
    painting: { flex: 1, width: '100%' },
    ticketLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    ticketNote: { fontFamily: readingFont },
    ticketRule: { flex: 1, height: StyleSheet.hairlineWidth, opacity: 0.7 },
    ticketTitle: { textAlign: 'center', textAlignVertical: 'center' },
    ticketDots: { borderTopWidth: 1, borderStyle: 'dotted', opacity: 0.55 },
    ticketAuthor: { textAlign: 'center' },
    bindingSpine: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      backgroundColor: BINDING.spine,
    },
    bindingLabel: { position: 'absolute', backgroundColor: BINDING.label, alignItems: 'center' },
    bindingTitle: { fontFamily: readingFont, textAlign: 'center', color: BINDING.ink },
    bindingAuthor: { textAlign: 'center', color: BINDING.quiet },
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
