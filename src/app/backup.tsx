import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackupError, createBackup, parseBackup, type Backup } from '@/backup/backupFile';
import { pickTextFile, shareFile, sharePdf } from '@/backup/device';
import { wordsHtml } from '@/backup/html';
import { fileDate, formatDate, wordRows } from '@/backup/table';
import { buildXlsx } from '@/backup/xlsx';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { spacing, useThemed, type Palette, readingFont } from '@/components/theme';
import { ALL_TEXTS } from '@/content';
import { titleOfChapter } from '@/content/chapters';
import { useDb } from '@/db/DbProvider';
import { listCardsByWord } from '@/db/reviewCards';
import { importWords, listWords } from '@/db/savedWords';
import { listReadTextIds, setTextRead } from '@/db/textProgress';
import { caps } from '@/i18n/caps';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function textTitle(textId: string): string | undefined {
  return ALL_TEXTS.find((text) => text.id === textId)?.title ?? titleOfChapter(textId);
}

type Message = { kind: 'ok' | 'error'; text: string };

export default function BackupScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);

  /** Runs one action at a time and turns a failure into a message. */
  async function run(action: () => Promise<Message | null>, failure: string) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch {
      setMessage({ kind: 'error', text: failure });
    } finally {
      setBusy(false);
    }
  }

  /** Loads the words, or reports that there is nothing to export. */
  async function wordsOrMessage() {
    const words = await listWords(db);
    return words.length > 0 ? words : null;
  }

  const nothing: Message = { kind: 'error', text: t('backup.nothing') };

  const onExcel = () =>
    run(async () => {
      const words = await wordsOrMessage();
      if (!words) return nothing;
      const headers: [string, string, string, string, string] = [
        t('backup.colWord'),
        t('backup.colSentence'),
        t('backup.colNote'),
        t('backup.colSource'),
        t('backup.colDate'),
      ];
      const bytes = buildXlsx(
        wordRows(words, headers, textTitle),
        t('words.title'),
        [24, 70, 32, 28, 12],
      );
      await shareFile(
        `readdy-kelimeler-${fileDate(Date.now())}.xlsx`,
        bytes,
        XLSX_MIME,
        t('backup.excel'),
      );
      return null;
    }, t('backup.exportFailed'));

  const onPdf = () =>
    run(async () => {
      const words = await wordsOrMessage();
      if (!words) return nothing;
      const now = Date.now();
      const html = wordsHtml(
        words,
        {
          title: t('backup.pdfTitle'),
          subtitle: t('backup.pdfSubtitle', { n: words.length, date: formatDate(now) }),
        },
        textTitle,
      );
      await sharePdf(`readdy-kelimeler-${fileDate(now)}.pdf`, html, t('backup.pdf'));
      return null;
    }, t('backup.exportFailed'));

  const onBackup = () =>
    run(async () => {
      const words = await wordsOrMessage();
      if (!words) return nothing;
      const now = Date.now();
      const read = [...(await listReadTextIds(db))];
      await shareFile(
        `readdy-yedek-${fileDate(now)}.readdy`,
        createBackup(words, read, now, await listCardsByWord(db)),
        'application/octet-stream',
        t('backup.backup'),
      );
      return null;
    }, t('backup.exportFailed'));

  const onPick = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await pickTextFile();
      if (text !== null) setPending(parseBackup(text));
    } catch (error) {
      const newer = error instanceof BackupError && error.problem === 'newer-version';
      setMessage({ kind: 'error', text: t(newer ? 'backup.newerVersion' : 'backup.notABackup') });
    } finally {
      setBusy(false);
    }
  };

  const onRestore = () => {
    const backup = pending;
    if (!backup) return;
    setPending(null);
    void run(async () => {
      const { added, alreadyThere } = await importWords(db, backup.words);
      for (const textId of backup.readTextIds) await setTextRead(db, textId, true);
      return { kind: 'ok', text: t('backup.restored', { added, existing: alreadyThere }) };
    }, t('backup.restoreFailed'));
  };

  const option = (title: string, description: string, onPress: () => void) => (
    <Pressable
      style={[styles.option, busy && styles.off]}
      disabled={busy}
      onPress={onPress}
      android_ripple={{ color: colors.selected }}
    >
      <Text style={styles.optionTitle}>{title}</Text>
      <Text style={styles.optionText}>{description}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.heading}>{caps(t('backup.exportHeading'))}</Text>
      {option(t('backup.excel'), t('backup.excelText'), () => void onExcel())}
      {option(t('backup.pdf'), t('backup.pdfText'), () => void onPdf())}

      <Text style={styles.heading}>{caps(t('backup.backupHeading'))}</Text>
      {option(t('backup.backup'), t('backup.backupText'), () => void onBackup())}
      {option(t('backup.restore'), t('backup.restoreText'), () => void onPick())}

      <View style={styles.status}>
        {busy && <ActivityIndicator color={colors.primary} />}
        {message && (
          <Text style={message.kind === 'ok' ? styles.ok : styles.error}>{message.text}</Text>
        )}
      </View>

      <ConfirmDialog
        visible={pending !== null}
        title={t('backup.restoreTitle')}
        message={
          pending
            ? t('backup.restoreMessage', {
                n: pending.words.length,
                date: formatDate(pending.exportedAt),
              })
            : undefined
        }
        confirmLabel={t('backup.restoreConfirm')}
        cancelLabel={t('words.cancel')}
        onConfirm={onRestore}
        onCancel={() => setPending(null)}
      />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
    heading: {
      marginTop: spacing.lg,
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.text,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
    },
    option: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    off: { opacity: 0.5 },
    optionTitle: { fontFamily: readingFont, fontSize: 19, color: colors.text },
    optionText: { marginTop: 2, fontSize: 14, lineHeight: 20, color: colors.muted },
    status: { marginTop: spacing.md, minHeight: 48, alignItems: 'center' },
    ok: { color: colors.success, fontSize: 15, textAlign: 'center' },
    error: { color: colors.danger, fontSize: 15, textAlign: 'center' },
  });
