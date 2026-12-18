import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { useDb } from '@/db/DbProvider';
import { addOwnText, ownTextId, type OwnTextOrigin } from '@/db/ownTexts';
import { pickImportFile } from '@/device/importFile';
import { readEpub, type EpubBook } from '@/import/epub';
import { estimateAnalysis } from '@/import/estimate';
import { countWords, MAX_IMPORT_WORDS, suggestTitle, toParagraphs } from '@/import/plainText';

const withoutExtension = (name: string) => name.replace(/\.\w+$/, '');

/** Brings in a text of the user's own: pasted, a .txt file or a chapter of an EPUB. */
export default function ImportScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const db = useDb();

  const [title, setTitle] = useState('');
  const [pasted, setPasted] = useState('');
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [book, setBook] = useState<{ name: string; epub: EpubBook } | null>(null);
  const [chapter, setChapter] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const chapterWords = useMemo(
    () => book?.epub.chapters.map((one) => countWords(one.paragraphs)) ?? [],
    [book],
  );
  const paragraphs = useMemo(
    () =>
      book ? (book.epub.chapters[chapter]?.paragraphs ?? []) : toParagraphs(file?.text ?? pasted),
    [book, chapter, file, pasted],
  );
  const words = useMemo(() => countWords(paragraphs), [paragraphs]);
  const tooLong = words > MAX_IMPORT_WORDS;
  const estimate = estimateAnalysis(words);

  const chapterTitle = (index: number) =>
    book?.epub.chapters[index]?.title || t('import.chapterNoTitle', { n: index + 1 });
  const suggested = book
    ? [book.epub.title || withoutExtension(book.name), chapterTitle(chapter)].join(' · ')
    : file
      ? withoutExtension(file.name)
      : suggestTitle(paragraphs);

  const onPick = async () => {
    setError(null);
    setBusy(true);
    try {
      const picked = await pickImportFile();
      if (!picked) return;
      if (picked.kind === 'unsupported') return setError(t('import.errorUnsupported'));
      if (picked.kind === 'txt') {
        setBook(null);
        setFile({ name: picked.name, text: picked.text });
        return;
      }
      const result = readEpub(picked.bytes);
      if (!result.ok) {
        return setError(t(result.problem === 'drm' ? 'import.errorDrm' : 'import.errorEpub'));
      }
      setFile(null);
      setChapter(0);
      setBook({ name: picked.name, epub: result.book });
    } catch {
      setError(t('import.errorFile'));
    } finally {
      setBusy(false);
    }
  };

  const onSave = async () => {
    if (paragraphs.length === 0) return setError(t('import.errorEmpty'));
    if (tooLong) return;
    const origin: OwnTextOrigin = book ? 'epub' : file ? 'txt' : 'paste';
    setBusy(true);
    try {
      const id = await addOwnText(db, { title: title.trim() || suggested, origin, paragraphs });
      router.replace({ pathname: '/reader/[id]', params: { id: ownTextId(id) } });
    } catch {
      setError(t('import.errorSave'));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={80}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>{t('import.intro')}</Text>

        <Pressable style={styles.secondary} onPress={onPick} disabled={busy}>
          <Text style={styles.secondaryText}>{t('import.pickFile')}</Text>
        </Pressable>

        {(file || book) && (
          <View style={styles.fileRow}>
            <Text style={styles.fileName} numberOfLines={1}>
              {t('import.file', { name: (file ?? book)?.name })}
            </Text>
            <Pressable
              hitSlop={8}
              onPress={() => {
                setFile(null);
                setBook(null);
                setError(null);
              }}
            >
              <Text style={styles.link}>{t('import.removeFile')}</Text>
            </Pressable>
          </View>
        )}

        {book && (
          <>
            <Text style={styles.label}>{t('import.chapters')}</Text>
            {book.epub.chapters.map((one, index) => (
              <Pressable
                key={index}
                style={styles.chapter}
                android_ripple={{ color: colors.border }}
                onPress={() => {
                  setChapter(index);
                  setError(null);
                }}
              >
                <Text style={[styles.chapterMark, index !== chapter && styles.hidden]}>✓</Text>
                <Text style={styles.chapterTitle} numberOfLines={1}>
                  {chapterTitle(index)}
                </Text>
                <Text style={styles.chapterWords}>
                  {chapterWords[index] > MAX_IMPORT_WORDS
                    ? t('import.chapterTooLong')
                    : t('texts.wordCount', { n: chapterWords[index] })}
                </Text>
              </Pressable>
            ))}
          </>
        )}

        {!file && !book && (
          <>
            <Text style={styles.label}>{t('import.paste')}</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={pasted}
              onChangeText={(value) => {
                setPasted(value);
                setError(null);
              }}
              placeholder={t('import.pastePlaceholder')}
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
            />
          </>
        )}

        <Text style={styles.label}>{t('import.name')}</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder={suggested}
          placeholderTextColor={colors.muted}
        />

        {paragraphs.length > 0 && (
          <>
            <Text style={styles.summary}>
              {t('import.summary', { words, paragraphs: paragraphs.length })}
            </Text>
            {tooLong ? (
              <Text style={styles.error}>{t('import.tooLong', { max: MAX_IMPORT_WORDS })}</Text>
            ) : (
              <View style={styles.box}>
                <Text style={styles.boxTitle}>{t('import.analysisTitle')}</Text>
                <Text style={styles.boxText}>
                  {t('import.analysis', {
                    minutes: estimate.minutes,
                    usd: estimate.usd.toFixed(2).replace('.', ','),
                  })}
                </Text>
              </View>
            )}
          </>
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={[styles.button, (busy || tooLong) && styles.buttonDisabled]}
          onPress={onSave}
          disabled={busy || tooLong}
        >
          <Text style={styles.buttonText}>{t('import.save')}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg },
    intro: { fontSize: 15, lineHeight: 22, color: colors.text },
    label: {
      marginTop: spacing.lg,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.muted,
    },
    input: {
      marginTop: spacing.sm,
      backgroundColor: colors.inset,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 11,
      fontSize: 16,
      color: colors.text,
    },
    multiline: { minHeight: 140, maxHeight: 280, textAlignVertical: 'top' },
    secondary: {
      marginTop: spacing.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      alignItems: 'center',
      paddingVertical: 14,
    },
    secondaryText: { color: colors.text, fontSize: 16 },
    fileRow: {
      marginTop: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    fileName: { flex: 1, fontSize: 14, color: colors.text },
    link: { fontSize: 14, color: colors.text, textDecorationLine: 'underline' },
    chapter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    chapterMark: { width: 16, fontSize: 15, color: colors.text },
    hidden: { opacity: 0 },
    chapterTitle: { flex: 1, fontFamily: readingFont, fontSize: 16, color: colors.text },
    chapterWords: { fontSize: 13, color: colors.muted },
    summary: { marginTop: spacing.lg, fontSize: 14, color: colors.text },
    box: {
      marginTop: spacing.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    boxTitle: { fontSize: 13, fontWeight: '600', color: colors.text },
    boxText: { marginTop: spacing.xs, fontSize: 13, lineHeight: 19, color: colors.muted },
    error: { marginTop: spacing.md, color: colors.danger, fontSize: 14, lineHeight: 20 },
    button: {
      marginTop: spacing.xl,
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      alignItems: 'center',
      paddingVertical: 14,
    },
    buttonDisabled: { opacity: 0.6 },
    buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
  });
