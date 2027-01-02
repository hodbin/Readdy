import { useTranslation } from 'react-i18next';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { Button } from '@/components/Button';
import { SectionLabel } from '@/components/SectionLabel';
import {
  boxLook,
  readingFont,
  spacing,
  useTheme,
  useThemed,
  type Palette,
} from '@/components/theme';
import { DESIGNS } from '@/db/designStore';
import { BOOK_FILES } from '../../content/books';
import { BRAND_TOPICS } from '../../content/brand';
import { MUSEUM_HERO } from '../../content/museum';
import { NATURE_FOREST } from '../../content/nature';
import { WINTER_MOUNTAIN } from '../../content/winter';

/**
 * The designs of the whole app (the owner, 2027-01-02): each a box with a
 * picture of itself, one of them chosen. Opened from the home tab.
 */
export default function ThemesScreen() {
  const { styles } = useThemed(makeStyles);
  const { design, setDesign } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const sample = BOOK_FILES[0];

  return (
    <ScrollView
      contentContainerStyle={[
        styles.screen,
        {
          paddingLeft: spacing.md + insets.left,
          paddingRight: spacing.md + insets.right,
          paddingBottom: spacing.xl + insets.bottom,
        },
      ]}
    >
      <Text style={styles.intro}>{t('themes.intro')}</Text>
      {DESIGNS.map((one) => (
        <View key={one} style={styles.box}>
          <View style={styles.line}>
            {one === 'museum' ? (
              <Image source={MUSEUM_HERO} style={styles.picture} />
            ) : one === 'winter' ? (
              <Image source={WINTER_MOUNTAIN} style={styles.picture} />
            ) : one === 'nature' ? (
              <Image source={NATURE_FOREST} style={styles.picture} />
            ) : one === 'brand' ? (
              <Image source={BRAND_TOPICS.geography} style={styles.photo} />
            ) : (
              <BookCover
                title={sample.title}
                author={sample.author}
                image={sample.cover}
                width={64}
              />
            )}
            <View style={styles.body}>
              {design === one && (
                <SectionLabel style={styles.label}>{t('themes.chosen')}</SectionLabel>
              )}
              <Text style={styles.title}>{t(`themes.names.${one}`)}</Text>
              <Text style={styles.about}>{t(`themes.about.${one}`)}</Text>
            </View>
          </View>
          {design !== one && (
            <View style={styles.foot}>
              <Button compact label={t('themes.choose')} onPress={() => setDesign(one)} />
            </View>
          )}
        </View>
      ))}
      <Text style={styles.credit}>{t('themes.credit')}</Text>
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { paddingTop: spacing.md },
    intro: { fontSize: 14, lineHeight: 20, color: colors.muted },
    box: { marginTop: spacing.md, padding: spacing.md - 2, ...boxLook(colors) },
    line: { flexDirection: 'row', gap: spacing.md - 2, alignItems: 'center' },
    picture: {
      width: 64,
      height: 93,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      borderRadius: 4,
    },
    photo: { width: 64, height: 93 },
    body: { flex: 1 },
    label: { marginTop: 0, marginBottom: 2, fontSize: 11 },
    title: { fontFamily: readingFont, fontSize: 19, lineHeight: 25, color: colors.text },
    about: { marginTop: 2, fontSize: 13, lineHeight: 18, color: colors.muted },
    foot: { alignItems: 'flex-end', marginTop: spacing.sm },
    credit: { marginTop: spacing.lg, fontSize: 12, lineHeight: 17, color: colors.muted },
  });
