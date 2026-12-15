import { Link } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/components/theme';
import { SHOW_DRAFTS, visibleTextsByLevel } from '@/content';
import { wordCount } from '@/content/types';

export default function TextsScreen() {
  const { t } = useTranslation();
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
            <Text style={styles.meta}>{t('texts.wordCount', { n: wordCount(item) })}</Text>
          </Pressable>
        </Link>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md },
  section: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, fontSize: 17, fontWeight: '600', color: colors.text },
  badge: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.badgeText,
    backgroundColor: colors.badge,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  meta: { marginTop: spacing.xs, fontSize: 14, color: colors.muted },
  empty: { textAlign: 'center', color: colors.muted, marginTop: spacing.lg },
});
