import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SectionLabel } from '@/components/SectionLabel';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Field } from '@/components/Field';
import { TextLink } from '@/components/TextLink';
import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { EXPLANATION_LANGUAGE } from '@/content';
import { readAnnotatedText, type AnnotatedText } from '@/content/annotated';
import { useDb } from '@/db/DbProvider';
import {
  addOwnBook,
  addOwnText,
  deleteOwnBook,
  ownTextId,
  type OwnTextOrigin,
} from '@/db/ownTexts';
import { discardImportCopy, pickImportFile } from '@/device/importFile';
import { deleteOwnCover, saveOwnCover } from '@/device/ownCovers';
import { deletePageImages, drawFigures } from '@/device/pageImages';
import { pagesToBook, splitLong, type Book } from '@/import/book';
import { readDocx } from '@/import/docx';
import { readEpub } from '@/import/epub';
import { estimateAnalysis } from '@/import/estimate';
import { readPdf } from '@/import/pdf';
import { countWords, MAX_IMPORT_WORDS, suggestTitle, toParagraphs } from '@/import/plainText';
import { PRESS_DELAY } from '@/components/pressDelay';

const withoutExtension = (name: string) => name.replace(/\.\w+$/, '');

type BookKind = 'epub' | 'docx' | 'pdf';
type Picked = { name: string; kind: BookKind | 'txt' | 'paste'; epub: Book };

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

// A part shorter than this is a cover, a contents page or the like.
const SHORT_PART_WORDS = 150;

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
  const [picked, setBook] = useState<Picked | null>(null);
  // A pasted text or a .txt over the limit is brought in as a book of parts.
  const plain = file?.text ?? pasted;
  const long = useMemo<Picked | null>(() => {
    if (picked || annotated) return null;
    const all = toParagraphs(plain);
    if (countWords(all) <= MAX_IMPORT_WORDS) return null;
    return {
      name: file?.name ?? '',
      kind: file ? 'txt' : 'paste',
      epub: splitLong({ title: '', chapters: [{ title: '', paragraphs: all }] }),
    };
  }, [picked, annotated, plain, file]);
  const book = picked ?? long;
  /** The copy of the picked PDF, kept until its pages have been drawn for the figures. */
  const pdfCopy = useRef<string | null>(null);
  const dropPdfCopy = () => {
    if (pdfCopy.current) discardImportCopy(pdfCopy.current);
    pdfCopy.current = null;
  };
  useEffect(() => dropPdfCopy, []);
  const [chapter, setChapter] = useState(0);
  /** A file with several parts is brought in whole, as a book, or one part of it. */
  const [whole, setWhole] = useState(false);
  /** The parts left out of the book. */
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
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
          : toParagraphs(plain),
    [annotated, book, chapter, plain],
  );
  const single = book?.epub.chapters.length === 1;
  const asBook = book !== null && !single && (whole || long !== null);
  const taken = useMemo(
    () =>
      chapterWords.map((_, index) => index).filter((index) => long !== null || !left.has(index)),
    [chapterWords, left, long],
  );
  const words = useMemo(
    () =>
      asBook ? taken.reduce((sum, index) => sum + chapterWords[index], 0) : countWords(paragraphs),
    [asBook, taken, chapterWords, paragraphs],
  );
  const tooLong = !asBook && words > MAX_IMPORT_WORDS;
  const estimate = estimateAnalysis(words);

  const chapterTitle = (index: number) => {
    const one = book?.epub.chapters[index];
    const [part, parts] = one?.part ?? [0, 0];
    // A text cut only because of its length: its parts are all there is to name.
    if (long) return t('import.partOnly', { n: part, all: parts });
    const name = one?.title
      ? one.title
      : one?.pages
        ? t('import.pages', { from: one.pages[0], to: one.pages[1] })
        : t('import.chapterNoTitle', { n: index + 1 });
    return part > 0 ? t('import.partOf', { name, n: part, all: parts }) : name;
  };
  const suggested = annotated
    ? annotated.text.title
    : book
      ? [
          book.epub.title || withoutExtension(book.name) || suggestTitle(paragraphs),
          ...(single || asBook ? [] : [chapterTitle(chapter)]),
        ].join(' · ')
      : file
        ? withoutExtension(file.name)
        : suggestTitle(paragraphs);

  const onPick = async () => {
    setError(null);
    setBusy(true);
    try {
      const chosen = await pickImportFile();
      if (!chosen) return;
      dropPdfCopy();
      if (chosen.kind === 'pdf') pdfCopy.current = chosen.uri;
      if (chosen.kind === 'unsupported') return setError(t('import.errorUnsupported'));
      if (chosen.kind === 'annotated') {
        const result = readAnnotatedText(chosen.text, EXPLANATION_LANGUAGE);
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
        setAnnotated({ name: chosen.name, text: result.text });
        return;
      }
      setAnnotated(null);
      if (chosen.kind === 'txt') {
        setBook(null);
        setFile({ name: chosen.name, text: chosen.text });
        return;
      }
      // Let the "busy" state reach the screen before a long file is read.
      await new Promise((resolve) => setTimeout(resolve, 30));
      const result = readBook(chosen.kind, chosen.bytes);
      if ('error' in result) {
        dropPdfCopy();
        return setError(t(result.error));
      }
      setFile(null);
      setChapter(0);
      // A book is taken whole; its very short parts (cover, contents) are
      // left out until the user says otherwise. A chapter over the limit
      // stands in parts.
      const read = splitLong(result.book);
      const sizes = read.chapters.map((one) => countWords(one.paragraphs));
      setWhole(chosen.kind === 'epub');
      setLeft(new Set(sizes.flatMap((size, index) => (size < SHORT_PART_WORDS ? [index] : []))));
      setBook({ name: chosen.name, kind: chosen.kind, epub: read });
    } catch {
      setError(t('import.errorFile'));
    } finally {
      setBusy(false);
    }
  };

  /** The file as a book: every part taken becomes a chapter. */
  const saveBook = async () => {
    if (!book) return;
    setBusy(true);
    let bookId: number | null = null;
    let cover: string | null = null;
    try {
      cover = book.epub.cover
        ? await saveOwnCover(book.epub.cover.bytes, book.epub.cover.type)
        : null;
      bookId = await addOwnBook(db, {
        title: title.trim() || suggested,
        author: book.epub.author,
        cover,
      });
      let order = 0;
      for (const index of taken) {
        const one = book.epub.chapters[index];
        const figures = (book.kind === 'pdf' && one.figures) || [];
        const folder =
          figures.length > 0 && pdfCopy.current
            ? await drawFigures(pdfCopy.current, figures)
            : null;
        const name = chapterTitle(index);
        // The heading a chapter opens with is its title already. Only where
        // no figure or kind is counted by paragraph.
        const repeated =
          book.kind !== 'pdf' &&
          one.paragraphs.length > 1 &&
          one.paragraphs[0].join(' ').trim() === name.trim();
        await addOwnText(db, {
          title: name,
          origin: book.kind,
          paragraphs: repeated ? one.paragraphs.slice(1) : one.paragraphs,
          ...(folder ? { figures: { folder, figures, cut: true } } : {}),
          ...(book.kind === 'pdf' && one.kinds ? { kinds: one.kinds } : {}),
          book: { id: bookId, order },
        });
        order += 1;
      }
      router.replace({ pathname: '/books/own/[id]', params: { id: String(bookId) } });
    } catch {
      // Half a book is no book.
      if (bookId !== null) {
        await deleteOwnBook(db, bookId)
          .then(({ folders }) => folders.forEach(deletePageImages))
          .catch(() => {});
      }
      deleteOwnCover(cover);
      setError(t('import.errorSave'));
      setBusy(false);
    }
  };

  const onSave = async () => {
    if (asBook) {
      if (taken.length === 0) return setError(t('import.errorEmpty'));
      return saveBook();
    }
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
      // The figures and tables of a PDF are drawn as pictures now.
      const figures = (book?.kind === 'pdf' && book.epub.chapters[chapter]?.figures) || [];
      const kinds = book?.epub.chapters[chapter]?.kinds;
      const folder =
        figures.length > 0 && pdfCopy.current ? await drawFigures(pdfCopy.current, figures) : null;
      const id = await addOwnText(db, {
        title: title.trim() || suggested,
        origin,
        paragraphs,
        ...(folder ? { figures: { folder, figures, cut: true } } : {}),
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

  // What could not be saved is said at the button; anything else is about the file or the text.
  const atSave = error === t('import.errorSave');

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={80}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>{t('import.intro')}</Text>

        <Button
          kind="secondary"
          label={t(busy ? 'import.reading' : 'import.pickFile')}
          style={styles.pick}
          disabled={busy}
          onPress={onPick}
        />

        {(file || picked || annotated) && (
          <View style={styles.fileRow}>
            <Text style={styles.fileName} numberOfLines={1}>
              {t('import.file', { name: (file ?? picked ?? annotated)?.name })}
            </Text>
            <TextLink
              label={t('import.removeFile')}
              onPress={() => {
                setFile(null);
                setBook(null);
                setAnnotated(null);
                setError(null);
                dropPdfCopy();
              }}
            />
          </View>
        )}

        {picked && !single && (
          <>
            <View style={styles.how}>
              <Chip label={t('import.wholeBook')} selected={whole} onPress={() => setWhole(true)} />
              <Chip label={t('import.onePart')} selected={!whole} onPress={() => setWhole(false)} />
            </View>
            <SectionLabel>{t(whole ? 'import.chaptersOfBook' : 'import.chapters')}</SectionLabel>
            {picked.epub.chapters.map((one, index) => (
              <Pressable
                key={index}
                style={styles.chapter}
                unstable_pressDelay={PRESS_DELAY}
                android_ripple={{ color: colors.border }}
                onPress={() => {
                  setError(null);
                  if (!whole) return setChapter(index);
                  const next = new Set(left);
                  if (!next.delete(index)) next.add(index);
                  setLeft(next);
                }}
              >
                <View
                  style={[
                    styles.chapterMark,
                    whole && styles.chapterMarkBox,
                    (whole ? !left.has(index) : index === chapter) && styles.chapterMarkOn,
                  ]}
                />
                <Text style={styles.chapterTitle} numberOfLines={1}>
                  {chapterTitle(index)}
                </Text>
                <Text style={styles.chapterWords}>
                  {t('texts.wordCount', { n: chapterWords[index] })}
                </Text>
              </Pressable>
            ))}
          </>
        )}

        {!file && !picked && !annotated && (
          <>
            <SectionLabel>{t('import.paste')}</SectionLabel>
            <Field
              style={styles.paste}
              value={pasted}
              onChangeText={(value) => {
                setPasted(value);
                setError(null);
              }}
              placeholder={t('import.pastePlaceholder')}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
            />
          </>
        )}

        {error && !atSave && <Text style={styles.error}>{error}</Text>}

        <SectionLabel>{t('import.name')}</SectionLabel>
        {annotated ? (
          <Text style={styles.fixedTitle}>{annotated.text.title}</Text>
        ) : (
          <Field
            style={styles.field}
            value={title}
            onChangeText={setTitle}
            placeholder={suggested}
          />
        )}

        {(asBook ? taken.length > 0 : paragraphs.length > 0) && (
          <>
            <Text style={styles.summary}>
              {asBook
                ? t(long ? 'import.longSummary' : 'import.bookSummary', {
                    chapters: taken.length,
                    words,
                  })
                : t('import.summary', { words, paragraphs: paragraphs.length })}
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

        {error && atSave && <Text style={styles.error}>{error}</Text>}

        <Button
          label={t(asBook ? 'import.saveBook' : 'import.save')}
          style={styles.button}
          disabled={busy || tooLong}
          onPress={onSave}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg },
    intro: { fontSize: 15, lineHeight: 22, color: colors.text },
    fixedTitle: {
      marginTop: spacing.sm,
      fontFamily: readingFont,
      fontSize: 18,
      color: colors.text,
    },
    fileRow: {
      marginTop: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    fileName: { flex: 1, fontSize: 14, color: colors.text },
    chapter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    chapterTitle: { flex: 1, fontFamily: readingFont, fontSize: 16, color: colors.text },
    chapterWords: { fontSize: 13, color: colors.muted },
    pick: { marginTop: spacing.md },
    field: { marginTop: spacing.sm },
    paste: { marginTop: spacing.sm, minHeight: 140, maxHeight: 280 },
    button: { marginTop: spacing.xl },
    // The chosen part is filled with ink, like any chosen chip.
    chapterMark: {
      width: 14,
      height: 14,
      borderRadius: 7,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chapterMarkBox: { borderRadius: 3 },
    how: { marginTop: spacing.lg, flexDirection: 'row', gap: spacing.sm },
    chapterMarkOn: { backgroundColor: colors.text, borderColor: colors.text },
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
  });
