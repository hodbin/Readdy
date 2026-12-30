import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BackupError, createBackup, parseBackup, type Backup } from '@/backup/backupFile';
import { pickTextFile, shareFile, sharePdf } from '@/backup/device';
import { wordsHtml } from '@/backup/html';
import { fileDate, formatDate, wordRows } from '@/backup/table';
import { buildXlsx } from '@/backup/xlsx';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SectionLabel } from '@/components/SectionLabel';
import { spacing, useThemed, type Palette } from '@/components/theme';
import { ALL_TEXTS } from '@/content';
import { titleOfChapter } from '@/content/chapters';
import { useDb } from '@/db/DbProvider';
import { listCardsByWord } from '@/db/reviewCards';
import { importWords, listWords } from '@/db/savedWords';
import { listReadTextIds, setTextRead } from '@/db/textProgress';
import { PRESS_DELAY } from '@/components/pressDelay';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function textTitle(textId: string): string | undefined {
  return ALL_TEXTS.find((text) => text.id === textId)?.title ?? titleOfChapter(textId);
}

type Row = 'excel' | 'pdf' | 'backup' | 'restore';
type Message = { kind: 'ok' | 'error'; text: string; at: Row };

export default function BackupScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  // The row whose action runs: its wheel and its message stand with it.
  const [busyAt, setBusyAt] = useState<Row | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);

  /** Runs one action at a time and turns a failure into a message. */
  async function run(at: Row, action: () => Promise<Omit<Message, 'at'> | null>, failure: string) {
    setBusy(true);
    setBusyAt(at);
    setMessage(null);
    try {
      const result = await action();
      setMessage(result && { ...result, at });
      if (!result) setBusyAt(null);
    } catch {
      setMessage({ kind: 'error', text: failure, at });
    } finally {
      setBusy(false);
    }
  }

  /** Loads the words, or reports that there is nothing to export. */
  async function wordsOrMessage() {
    const words = await listWords(db);
    return words.length > 0 ? words : null;
  }

  const nothing = { kind: 'error' as const, text: t('backup.nothing') };

  const onExcel = () =>
    run(
      'excel',
      async () => {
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
      },
      t('backup.exportFailed'),
    );

  const onPdf = () =>
    run(
      'pdf',
      async () => {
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
      },
      t('backup.exportFailed'),
    );

  const onBackup = () =>
    run(
      'backup',
      async () => {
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
      },
      t('backup.exportFailed'),
    );

  const onPick = async () => {
    setBusy(true);
    setBusyAt('restore');
    setMessage(null);
    try {
      const text = await pickTextFile();
      if (text !== null) setPending(parseBackup(text));
    } catch (error) {
      const newer = error instanceof BackupError && error.problem === 'newer-version';
      setMessage({
        kind: 'error',
        text: t(newer ? 'backup.newerVersion' : 'backup.notABackup'),
        at: 'restore',
      });
    } finally {
      setBusy(false);
    }
  };

  const onRestore = () => {
    const backup = pending;
    if (!backup) return;
    setPending(null);
    void run(
      'restore',
      async () => {
        const { added, alreadyThere } = await importWords(db, backup.words);
        for (const textId of backup.readTextIds) await setTextRead(db, textId, true);
        return {
          kind: 'ok' as const,
          text: t('backup.restored', { added, existing: alreadyThere }),
        };
      },
      t('backup.restoreFailed'),
    );
  };

  const option = (at: Row, title: string, description: string, onPress: () => void) => (
    <Pressable
      key={at}
      style={styles.option}
      disabled={busy}
      onPress={onPress}
      unstable_pressDelay={PRESS_DELAY}
      android_ripple={{ color: colors.selected }}
    >
      <View style={styles.optionHead}>
        <Text style={[styles.optionTitle, busy && styles.off]}>{title}</Text>
        {busy && busyAt === at ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        )}
      </View>
      <Text style={styles.optionText}>{description}</Text>
      {message?.at === at && (
        <Text style={message.kind === 'ok' ? styles.ok : styles.error}>{message.text}</Text>
      )}
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SectionLabel rule>{t('backup.exportHeading')}</SectionLabel>
      {option('excel', t('backup.excel'), t('backup.excelText'), () => void onExcel())}
      {option('pdf', t('backup.pdf'), t('backup.pdfText'), () => void onPdf())}

      <SectionLabel rule>{t('backup.backupHeading')}</SectionLabel>
      {option('backup', t('backup.backup'), t('backup.backupText'), () => void onBackup())}
      {option('restore', t('backup.restore'), t('backup.restoreText'), () => void onPick())}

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
    option: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    off: { color: colors.muted },
    optionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    optionTitle: { flex: 1, fontSize: 16, color: colors.text },
    optionText: { marginTop: 2, fontSize: 14, lineHeight: 20, color: colors.muted },
    ok: { marginTop: spacing.sm, color: colors.success, fontSize: 13, lineHeight: 19 },
    error: { marginTop: spacing.sm, color: colors.danger, fontSize: 13, lineHeight: 19 },
  });
