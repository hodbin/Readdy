import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { EXPLANATION_LANGUAGE } from '@/content';
import { readAnnotatedText, type AnnotatedText } from '@/content/annotated';
import { useDb } from '@/db/DbProvider';
import { addOwnText, ownTextId, type OwnTextOrigin } from '@/db/ownTexts';
import { discardImportCopy, pickImportFile } from '@/device/importFile';
import { drawPages } from '@/device/pageImages';
import { pagesToBook, type Book } from '@/import/book';
import { readDocx } from '@/import/docx';
import { readEpub } from '@/import/epub';
import { estimateAnalysis } from '@/import/estimate';
import { readPdf } from '@/import/pdf';
import { countWords, MAX_IMPORT_WORDS, suggestTitle, toParagraphs } from '@/import/plainText';

const withoutExtension = (name: string) => name.replace(/\.\w+$/, '');

type BookKind = 'epub' | 'docx' | 'pdf';

/** Reads a picked book or document; the error is an i18n key. */
function readBook(kind: BookKind, bytes: Uint8Array): { book: Book } | { error: string } {
  if (kind === 'epub') {
    const result = readEpub(bytes);
    if (result.ok) return { book: result.book };
    return { error: result.problem === 'drm' ? 'import.errorDrm' : 'import.errorEpub' };
  }
  if (kind === 'docx') {
    const result = readDocx(bytes);
    return result.ok ? { book: result.book } : { error: 'import.errorDocx' };
  }
  const result = readPdf(bytes);
  if (result.ok) return { book: pagesToBook(result.pages) };
  const errors = {
    encrypted: 'import.errorPdfLocked',
    noText: 'import.errorPdfNoText',
    invalid: 'import.errorPdf',
  };
  return { error: errors[result.problem] };
}

/** Brings in a text of the user's own: pasted, a .txt file, or a part of a book or document. */
export default function ImportScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const db = useDb();

  const [title, setTitle] = useState('');
  const [pasted, setPasted] = useState('');
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  /** A text that came with its explanations; shown and saved as it is. */
  const [annotated, setAnnotated] = useState<{ name: string; text: AnnotatedText } | null>(null);
  const [book, setBook] = useState<{ name: string; kind: BookKind; epub: Book } | null>(null);
  /** The copy of the picked PDF, kept until its pages have been drawn for the figures. */
  const pdfCopy = useRef<string | null>(null);
  const dropPdfCopy = () => {
    if (pdfCopy.current) discardImportCopy(pdfCopy.current);
    pdfCopy.current = null;
  };
  useEffect(() => dropPdfCopy, []);
  const [chapter, setChapter] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const chapterWords = useMemo(
    () => book?.epub.chapters.map((one) => countWords(one.paragraphs)) ?? [],
    [book],
  );
  const paragraphs = useMemo(
    () =>
      annotated
        ? annotated.text.paragraphs
        : book
          ? (book.epub.chapters[chapter]?.paragraphs ?? [])
          : toParagraphs(file?.text ?? pasted),
    [annotated, book, chapter, file, pasted],
  );
  const words = useMemo(() => countWords(paragraphs), [paragraphs]);
  const tooLong = words > MAX_IMPORT_WORDS;
  const estimate = estimateAnalysis(words);

  const chapterTitle = (index: number) => {
    const one = book?.epub.chapters[index];
    if (one?.title) return one.title;
    if (one?.pages) return t('import.pages', { from: one.pages[0], to: one.pages[1] });
    return t('import.chapterNoTitle', { n: index + 1 });
  };
  const single = book?.epub.chapters.length === 1;
  const suggested = annotated
    ? annotated.text.title
    : book
      ? [
          book.epub.title || withoutExtension(book.name),
          ...(single ? [] : [chapterTitle(chapter)]),
        ].join(' · ')
      : file
        ? withoutExtension(file.name)
        : suggestTitle(paragraphs);

  const onPick = async () => {
    setError(null);
    setBusy(true);
    try {
      const picked = await pickImportFile();
      if (!picked) return;
      dropPdfCopy();
      if (picked.kind === 'pdf') pdfCopy.current = picked.uri;
      if (picked.kind === 'unsupported') return setError(t('import.errorUnsupported'));
      if (picked.kind === 'annotated') {
        const result = readAnnotatedText(picked.text, EXPLANATION_LANGUAGE);
        if (!result.ok) {
          return setError(
            t(
              result.problem === 'version'
                ? 'import.errorAnnotatedVersion'
                : 'import.errorAnnotated',
            ),
          );
        }
        setBook(null);
        setFile(null);
        setAnnotated({ name: picked.name, text: result.text });
        return;
      }
      setAnnotated(null);
      if (picked.kind === 'txt') {
        setBook(null);
        setFile({ name: picked.name, text: picked.text });
        return;
      }
      // Let the "busy" state reach the screen before a long file is read.
      await new Promise((resolve) => setTimeout(resolve, 30));
      const result = readBook(picked.kind, picked.bytes);
      if ('error' in result) {
        dropPdfCopy();
        return setError(t(result.error));
      }
      setFile(null);
      setChapter(0);
      setBook({ name: picked.name, kind: picked.kind, epub: result.book });
    } catch {
      setError(t('import.errorFile'));
    } finally {
      setBusy(false);
    }
  };

  const onSave = async () => {
    if (paragraphs.length === 0) return setError(t('import.errorEmpty'));
    if (tooLong) return;
    const origin: OwnTextOrigin = annotated
      ? 'annotated'
      : book
        ? book.kind
        : file
          ? 'txt'
          : 'paste';
    setBusy(true);
    try {
      // The figures and tables of a PDF: their pages are drawn as pictures now.
      const figures = (book?.kind === 'pdf' && book.epub.chapters[chapter]?.figures) || [];
      const kinds = book?.epub.chapters[chapter]?.kinds;
      const folder =
        figures.length > 0 && pdfCopy.current
          ? await drawPages(
              pdfCopy.current,
              figures.map((figure) => figure.page),
            )
          : null;
      const id = await addOwnText(db, {
        title: title.trim() || suggested,
        origin,
        paragraphs,
        ...(folder ? { figures: { folder, figures } } : {}),
        ...(book?.kind === 'pdf' && kinds ? { kinds } : {}),
        // The explanation of the title belongs to the title in the file.
        ...(annotated
          ? { title: annotated.text.title, explanations: annotated.text.explanations }
          : {}),
      });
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
          <Text style={styles.secondaryText}>{t(busy ? 'import.reading' : 'import.pickFile')}</Text>
        </Pressable>

        {(file || book || annotated) && (
          <View style={styles.fileRow}>
            <Text style={styles.fileName} numberOfLines={1}>
              {t('import.file', { name: (file ?? book ?? annotated)?.name })}
            </Text>
            <Pressable
              hitSlop={8}
              onPress={() => {
                setFile(null);
                setBook(null);
                setAnnotated(null);
                setError(null);
                dropPdfCopy();
              }}
            >
              <Text style={styles.link}>{t('import.removeFile')}</Text>
            </Pressable>
          </View>
        )}

        {book && !single && (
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

        {!file && !book && !annotated && (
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
        {annotated ? (
          <Text style={styles.fixedTitle}>{annotated.text.title}</Text>
        ) : (
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder={suggested}
            placeholderTextColor={colors.muted}
          />
        )}

        {paragraphs.length > 0 && (
          <>
            <Text style={styles.summary}>
              {t('import.summary', { words, paragraphs: paragraphs.length })}
            </Text>
            {tooLong ? (
              <Text style={styles.error}>{t('import.tooLong', { max: MAX_IMPORT_WORDS })}</Text>
            ) : annotated ? (
              <View style={styles.box}>
                <Text style={styles.boxTitle}>{t('import.annotatedTitle')}</Text>
                <Text style={styles.boxText}>{t('import.annotated')}</Text>
              </View>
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
    fixedTitle: {
      marginTop: spacing.sm,
      fontFamily: readingFont,
      fontSize: 18,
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
