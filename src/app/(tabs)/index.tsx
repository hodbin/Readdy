import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { SHOW_DRAFTS, visibleTextsByLevel } from '@/content';
import { wordCount } from '@/content/types';
import { useDb } from '@/db/DbProvider';
import { countWordsByText } from '@/db/savedWords';
import { listReadTextIds } from '@/db/textProgress';

export default function TextsScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const [savedCounts, setSavedCounts] = useState<Record<string, number>>({});
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());

  // Refresh whenever the tab comes back into view, e.g. after reading a text.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([countWordsByText(db), listReadTextIds(db)])
        .then(([counts, read]) => {
          if (cancelled) return;
          setSavedCounts(counts);
          setReadIds(read);
        })
        .catch(() => {
          // The list is still usable without these extras.
        });
      return () => {
        cancelled = true;
      };
    }, [db]),
  );
  const sections = useMemo(
    () =>
      visibleTextsByLevel(SHOW_DRAFTS).map((group) => ({
        title: t('texts.level', { level: group.level }),
        data: group.texts,
      })),
    [t],
  );

  return (
    <SectionList
      sections={sections}
      keyExtractor={(text) => text.id}
      extraData={[savedCounts, readIds]}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<Text style={styles.empty}>{t('texts.empty')}</Text>}
      renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
      renderItem={({ item }) => (
        <Link href={{ pathname: '/reader/[id]', params: { id: item.id } }} asChild>
          <Pressable style={styles.card} android_ripple={{ color: colors.border }}>
            <View style={styles.cardHeader}>
              <Text style={styles.title}>{item.title}</Text>
              {item.status === 'draft' && <Text style={styles.badge}>{t('texts.draft')}</Text>}
            </View>
            <Text style={styles.meta}>
              {t('texts.wordCount', { n: wordCount(item) })}
              {savedCounts[item.id]
                ? ` · ${t('texts.savedCount', { n: savedCounts[item.id] })}`
                : ''}
              {readIds.has(item.id) && <Text style={styles.read}> · {t('texts.read')}</Text>}
            </Text>
          </Pressable>
        </Link>
      )}
    />
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
    section: {
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
      textTransform: 'uppercase',
      marginTop: spacing.lg,
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.text,
    },
    card: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    title: { flex: 1, fontFamily: readingFont, fontSize: 19, lineHeight: 26, color: colors.text },
    badge: {
      fontSize: 11,
      letterSpacing: 0.5,
      color: colors.badgeText,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.badgeText,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: radius.sm,
      textTransform: 'uppercase',
    },
    read: { color: colors.text },
    meta: { marginTop: 2, fontSize: 13, color: colors.muted },
    empty: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
  });
