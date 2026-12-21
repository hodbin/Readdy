import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';

import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { SHOW_DRAFTS, visibleTextsByLevel } from '@/content';
import { wordCount } from '@/content/types';
import { useDb } from '@/db/DbProvider';
import { deleteOwnText, listOwnTexts, ownTextId, type OwnTextSummary } from '@/db/ownTexts';
import { deletePageImages } from '@/device/pageImages';
import {
  deleteScannedPage,
  listScannedPages,
  pageExcerpt,
  type ScannedPage,
} from '@/db/scannedPages';
import { countWordsByText } from '@/db/savedWords';
import { listReadTextIds } from '@/db/textProgress';

export default function TextsScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const [savedCounts, setSavedCounts] = useState<Record<string, number>>({});
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [tab, setTab] = useState<'texts' | 'own' | 'pages'>('texts');
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [toDelete, setToDelete] = useState<ScannedPage | null>(null);
  const [ownTexts, setOwnTexts] = useState<OwnTextSummary[]>([]);
  const [ownToDelete, setOwnToDelete] = useState<OwnTextSummary | null>(null);

  // Refresh whenever the tab comes back into view, e.g. after reading a text.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([
        countWordsByText(db),
        listReadTextIds(db),
        listScannedPages(db),
        listOwnTexts(db),
      ])
        .then(([counts, read, scanned, own]) => {
          if (cancelled) return;
          setSavedCounts(counts);
          setReadIds(read);
          setPages(scanned);
          setOwnTexts(own);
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

  const onConfirmDelete = () => {
    const page = toDelete;
    setToDelete(null);
    if (!page) return;
    deleteScannedPage(db, page.id)
      .then(() => setPages((all) => all.filter((other) => other.id !== page.id)))
      .catch(() => {
        // The page stays in the list.
      });
  };

  const onConfirmDeleteOwn = () => {
    const text = ownToDelete;
    setOwnToDelete(null);
    if (!text) return;
    deleteOwnText(db, text.id)
      .then((folder) => {
        if (folder) deletePageImages(folder);
        setOwnTexts((all) => all.filter((other) => other.id !== text.id));
      })
      .catch(() => {
        // The text stays in the list.
      });
  };

  const tabLabels = {
    texts: t('texts.tabTexts'),
    own: t('texts.tabOwn'),
    pages: t('texts.tabPages'),
  };
  const tabCounts = { texts: 0, own: ownTexts.length, pages: pages.length };

  const tabs = (
    <View style={styles.tabs}>
      {(['texts', 'own', 'pages'] as const).map((key) => (
        <Pressable
          key={key}
          style={[styles.chip, tab === key && styles.chipActive]}
          onPress={() => setTab(key)}
        >
          <Text style={[styles.chipText, tab === key && styles.chipTextActive]}>
            {tabLabels[key]}
            {tabCounts[key] > 0 ? ` · ${tabCounts[key]}` : ''}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  if (tab === 'own') {
    return (
      <>
        <FlatList
          data={ownTexts}
          keyExtractor={(text) => String(text.id)}
          extraData={[savedCounts, readIds]}
          contentContainerStyle={styles.list}
          ListHeaderComponent={tabs}
          ListEmptyComponent={<Text style={styles.empty}>{t('texts.ownEmpty')}</Text>}
          ListFooterComponent={
            <Link href="/import" asChild>
              <Pressable style={styles.add}>
                <Text style={styles.addLabel}>{t('texts.addOwn')}</Text>
              </Pressable>
            </Link>
          }
          renderItem={({ item }) => {
            const textId = ownTextId(item.id);
            return (
              <View style={styles.pageRow}>
                <Link href={{ pathname: '/reader/[id]', params: { id: textId } }} asChild>
                  <Pressable style={styles.pageBody} android_ripple={{ color: colors.border }}>
                    <Text style={styles.title} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={styles.meta}>
                      {t('texts.wordCount', { n: item.wordCount })}
                      {item.explained ? ` · ${t('texts.explained')}` : ''}
                      {savedCounts[textId]
                        ? ` · ${t('texts.savedCount', { n: savedCounts[textId] })}`
                        : ''}
                      {readIds.has(textId) && <Text style={styles.read}> · {t('texts.read')}</Text>}
                    </Text>
                  </Pressable>
                </Link>
                <Pressable
                  style={styles.trash}
                  hitSlop={8}
                  accessibilityLabel={t('texts.deleteOwn')}
                  onPress={() => setOwnToDelete(item)}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.muted} />
                </Pressable>
              </View>
            );
          }}
        />
        <ConfirmDialog
          visible={ownToDelete !== null}
          title={t('texts.deleteOwnTitle')}
          message={t('texts.deleteOwnMessage')}
          confirmLabel={t('texts.delete')}
          cancelLabel={t('texts.cancel')}
          destructive
          onConfirm={onConfirmDeleteOwn}
          onCancel={() => setOwnToDelete(null)}
        />
      </>
    );
  }

  if (tab === 'pages') {
    return (
      <>
        <FlatList
          data={pages}
          keyExtractor={(page) => String(page.id)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={tabs}
          ListEmptyComponent={<Text style={styles.empty}>{t('texts.pagesEmpty')}</Text>}
          ListFooterComponent={
            <Link href="/capture" asChild>
              <Pressable style={styles.add}>
                <Text style={styles.addLabel}>{t('texts.addPage')}</Text>
              </Pressable>
            </Link>
          }
          renderItem={({ item }) => (
            <View style={styles.pageRow}>
              <Link href={{ pathname: '/capture', params: { page: String(item.id) } }} asChild>
                <Pressable style={styles.pageBody} android_ripple={{ color: colors.border }}>
                  <Text style={styles.excerpt} numberOfLines={2}>
                    {pageExcerpt(item.page)}
                  </Text>
                  <Text style={styles.meta}>
                    {item.label || t('texts.pageNoLabel')} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString('tr-TR')}
                  </Text>
                </Pressable>
              </Link>
              <Pressable
                style={styles.trash}
                hitSlop={8}
                accessibilityLabel={t('texts.deletePage')}
                onPress={() => setToDelete(item)}
              >
                <Ionicons name="trash-outline" size={20} color={colors.muted} />
              </Pressable>
            </View>
          )}
        />
        <ConfirmDialog
          visible={toDelete !== null}
          title={t('texts.deletePageTitle')}
          message={t('texts.deletePageMessage')}
          confirmLabel={t('texts.delete')}
          cancelLabel={t('texts.cancel')}
          destructive
          onConfirm={onConfirmDelete}
          onCancel={() => setToDelete(null)}
        />
      </>
    );
  }

  return (
    <SectionList
      ListHeaderComponent={tabs}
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
    tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.md },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    chipActive: { backgroundColor: colors.text, borderColor: colors.text },
    chipText: { fontSize: 13, color: colors.text },
    chipTextActive: { color: colors.background, fontWeight: '600' },
    pageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    pageBody: { flex: 1, paddingVertical: spacing.md },
    excerpt: { fontFamily: readingFont, fontSize: 17, lineHeight: 24, color: colors.text },
    trash: { padding: spacing.sm },
    add: {
      marginTop: spacing.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      alignItems: 'center',
      paddingVertical: 14,
    },
    addLabel: { color: colors.text, fontSize: 16 },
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
