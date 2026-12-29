import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toPageText, type PageText } from '@/capture/pageText';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { SectionLabel } from '@/components/SectionLabel';
import { TextLink } from '@/components/TextLink';
import { spacing, useThemed, type Palette, radius, readingFont } from '@/components/theme';
import { useDb } from '@/db/DbProvider';
import { listSourceLabels, saveWord } from '@/db/savedWords';
import { addScannedPage, getScannedPage, setScannedPageLabel } from '@/db/scannedPages';
import { scanPage } from '@/device/pageScan';
import { translateFromEnglish } from '@/device/translate';
import { buildSelection, findPhrase } from '@/reader/selection';
import { tokenize } from '@/reader/tokenize';
import { suggestSources } from '@/words/suggest';

/** The words picked on the page: all in one sentence. */
interface Picked {
  paragraph: number;
  sentence: number;
  words: number[];
}

type Stage = 'start' | 'working' | 'page';

/**
 * Adds words from the user's own printed book with the camera: a photo of
 * the page is read on the device, the user taps a word, and the word is saved
 * with its one sentence. The recognised text of the page is kept on the
 * device (never the picture), so it can be opened again from the texts tab:
 * `?page=<id>` opens such a page.
 */
export default function CaptureScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const db = useDb();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ page?: string }>();
  const openId = params.page ? Number(params.page) : null;

  const [stage, setStage] = useState<Stage>(openId === null ? 'start' : 'working');
  /** The row this page is kept in; null when it could not be stored. */
  const [pageId, setPageId] = useState<number | null>(null);
  const [page, setPage] = useState<PageText>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  /** The sentence as the user corrected it, while words are picked. */
  const [sentence, setSentence] = useState('');
  const [note, setNote] = useState('');
  const [source, setSource] = useState('');
  const [sourceFocused, setSourceFocused] = useState(false);
  const [usedLabels, setUsedLabels] = useState<string[]>([]);
  const [error, setErrorText] = useState<string | null>(null);
  /** The field a complaint is about: it is shown right under that field. */
  const [errorAt, setErrorAt] = useState<'sentence' | 'form'>('form');
  const setError = (text: string | null, at: 'sentence' | 'form' = 'form') => {
    setErrorText(text);
    setErrorAt(at);
  };
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  /** The automatic translation of the picked words and their sentence. */
  const [auto, setAuto] = useState<
    'working' | 'failed' | { word: string | null; sentence: string | null } | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    listSourceLabels(db)
      .then((labels) => {
        if (!cancelled) setUsedLabels(labels);
      })
      .catch(() => {
        // Suggestions are optional.
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  useEffect(() => {
    if (openId === null) return;
    let cancelled = false;
    getScannedPage(db, openId)
      .then((stored) => {
        if (cancelled) return;
        if (!stored) return setStage('start');
        setPage(stored.page);
        setPageId(stored.id);
        setSource(stored.label);
        setStage('page');
      })
      .catch(() => {
        if (!cancelled) setStage('start');
      });
    return () => {
      cancelled = true;
    };
  }, [db, openId]);

  const suggestions = useMemo(
    () => (sourceFocused ? suggestSources(source, usedLabels) : []),
    [sourceFocused, source, usedLabels],
  );

  const original = picked ? page[picked.paragraph][picked.sentence] : '';
  const selection = useMemo(
    () => (picked ? buildSelection(original, tokenize(original), picked.words) : null),
    [picked, original],
  );

  const scan = async (from: 'camera' | 'library') => {
    setProblem(null);
    setStage('working');
    const result = await scanPage(from);
    if (result.kind === 'text') {
      const text = toPageText(result.blocks);
      if (text.length > 0) {
        setPage(text);
        // Keeping the page is an extra: words can be saved without it.
        setPageId(await addScannedPage(db, text, source).catch(() => null));
        setPicked(null);
        setLastSaved(null);
        setSavedCount(0);
        setStage('page');
        return;
      }
      setProblem(t('capture.empty'));
    } else if (result.kind !== 'cancelled') {
      setProblem(t(result.kind === 'denied' ? 'capture.denied' : 'capture.failed'));
    }
    setStage(page.length > 0 ? 'page' : 'start');
  };

  const renamePage = (label: string) => {
    if (pageId !== null) void setScannedPageLabel(db, pageId, label).catch(() => undefined);
  };

  const onTranslate = async () => {
    if (!selection) return;
    setAuto('working');
    const words = selection.surface.replace(/\s*…\s*/g, ' ');
    const [word, whole] = await Promise.all([
      translateFromEnglish(words),
      translateFromEnglish(sentence),
    ]);
    setAuto(word || whole ? { word, sentence: whole } : 'failed');
  };

  const onWord = (paragraph: number, at: number, word: number) => {
    setError(null);
    setAuto(null);
    setLastSaved(null);
    const same = picked && picked.paragraph === paragraph && picked.sentence === at;
    const words = same
      ? picked.words.includes(word)
        ? picked.words.filter((other) => other !== word)
        : [...picked.words, word]
      : [word];
    if (words.length === 0) return setPicked(null);
    if (!same) {
      setSentence(page[paragraph][at]);
      setNote('');
    }
    setPicked({ paragraph, sentence: at, words });
  };

  const onSave = async () => {
    if (!selection) return;
    const clean = sentence.replace(/\s+/g, ' ').trim();
    // Untouched, the sentence keeps the exact places tapped; corrected, the
    // word is looked for again in what the user wrote.
    const found = clean === original ? selection : findPhrase(clean, selection.surface);
    if (!found) return setError(t('capture.notInSentence'), 'sentence');
    setSaving(true);
    try {
      const result = await saveWord(db, {
        ...found,
        sentence: clean,
        sourceType: 'camera',
        sourceLabel: source.replace(/\s+/g, ' ').trim(),
        note,
      });
      if (!result.created) return setError(t('capture.alreadySaved'));
      setLastSaved(found.surface);
      setSavedCount((n) => n + 1);
      setPicked(null);
      setAuto(null);
      setError(null);
    } catch {
      setError(t('capture.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (stage !== 'page') {
    return (
      <View style={[styles.screen, styles.start]}>
        <Text style={styles.intro}>{t('capture.intro')}</Text>
        {problem && <Text style={styles.error}>{problem}</Text>}
        {stage === 'working' ? (
          <View style={styles.working}>
            <ActivityIndicator color={colors.text} />
            <Text style={styles.help}>{t('capture.working')}</Text>
          </View>
        ) : (
          <>
            <Button
              label={t('capture.takePhoto')}
              style={styles.spaced}
              onPress={() => void scan('camera')}
            />
            <Button
              kind="secondary"
              label={t('capture.choosePhoto')}
              style={styles.next}
              onPress={() => void scan('library')}
            />
          </>
        )}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={80}>
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingLeft: spacing.lg + insets.left, paddingRight: spacing.lg + insets.right },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.help}>
          {t('capture.tapHint')}
          {pageId !== null && ` ${t('capture.kept')}`}
        </Text>
        {problem && <Text style={styles.error}>{problem}</Text>}

        {page.map((paragraph, p) => (
          <Text key={p} style={styles.paragraph}>
            {paragraph.map((text, s) => (
              <Text key={s}>
                {tokenize(text).map((token, index) =>
                  token.isWord ? (
                    <Text
                      key={index}
                      style={
                        picked?.paragraph === p &&
                        picked.sentence === s &&
                        picked.words.includes(token.wordIndex) &&
                        styles.picked
                      }
                      onPress={() => onWord(p, s, token.wordIndex)}
                      suppressHighlighting
                    >
                      {token.text}
                    </Text>
                  ) : (
                    token.text
                  ),
                )}{' '}
              </Text>
            ))}
          </Text>
        ))}

        {savedCount > 0 && (
          <Text style={styles.help}>{t('capture.savedCount', { n: savedCount })}</Text>
        )}
        <SectionLabel style={styles.label}>{t('capture.source')}</SectionLabel>
        <Field
          value={source}
          onChangeText={setSource}
          onFocus={() => setSourceFocused(true)}
          // Hide a moment later, so a tap on a suggestion still lands on it.
          onBlur={() => {
            setTimeout(() => setSourceFocused(false), 150);
            renamePage(source);
          }}
        />
        {suggestions.length > 0 && (
          <View style={styles.suggestions}>
            {suggestions.map((name) => (
              <Pressable
                key={name}
                style={styles.suggestion}
                onPress={() => {
                  setSource(name);
                  setSourceFocused(false);
                  renamePage(name);
                }}
              >
                <Text style={styles.suggestionText}>{name}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Button
          kind="secondary"
          label={t('capture.another')}
          style={styles.spaced}
          onPress={() => void scan('camera')}
        />
      </ScrollView>

      {lastSaved && !selection && (
        <View style={[styles.bar, { paddingBottom: spacing.md + insets.bottom }]}>
          <Text style={styles.savedLine}>{t('capture.saved', { word: lastSaved })}</Text>
        </View>
      )}
      {selection && (
        <View style={[styles.bar, { paddingBottom: spacing.md + insets.bottom }]}>
          <Text style={styles.word}>{selection.surface}</Text>
          <SectionLabel style={styles.label}>{t('capture.sentence')}</SectionLabel>
          <Field
            style={styles.multiline}
            value={sentence}
            onChangeText={(value) => {
              setSentence(value);
              setError(null);
            }}
            multiline
          />
          {error && errorAt === 'sentence' && <Text style={styles.fieldError}>{error}</Text>}
          <SectionLabel style={styles.label}>{t('capture.note')}</SectionLabel>
          <Field value={note} onChangeText={setNote} />
          {(auto === null || auto === 'failed') && (
            <TextLink
              label={t('capture.translate')}
              style={styles.link}
              onPress={() => void onTranslate()}
            />
          )}
          {auto === 'working' && <Text style={styles.help}>{t('capture.translating')}</Text>}
          {auto === 'failed' && <Text style={styles.error}>{t('capture.translateFailed')}</Text>}
          {auto !== null && typeof auto === 'object' && (
            <View style={styles.auto}>
              <Text style={styles.autoLabel}>{t('capture.autoLabel')}</Text>
              {auto.word && <Text style={styles.autoWord}>{auto.word}</Text>}
              {auto.sentence && <Text style={styles.autoSentence}>{auto.sentence}</Text>}
              {auto.word && note.trim() !== auto.word && (
                <TextLink
                  label={t('capture.useAsNote')}
                  style={styles.link}
                  onPress={() => setNote(auto.word ?? '')}
                />
              )}
            </View>
          )}
          {error && errorAt === 'form' && <Text style={styles.error}>{error}</Text>}
          <View style={styles.row}>
            <Button
              kind="secondary"
              label={t('capture.cancel')}
              style={styles.flex}
              onPress={() => {
                setPicked(null);
                setAuto(null);
              }}
            />
            <Button
              label={t('capture.save')}
              style={styles.flex}
              disabled={saving}
              onPress={() => void onSave()}
            />
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    start: { padding: spacing.lg },
    intro: { fontSize: 16, lineHeight: 24, color: colors.text },
    working: { marginTop: spacing.xl, alignItems: 'center', gap: spacing.sm },
    page: { paddingVertical: spacing.lg },
    paragraph: {
      marginTop: spacing.md,
      fontFamily: readingFont,
      fontSize: 19,
      lineHeight: 32,
      color: colors.text,
    },
    // A pick, not a saved word: the same tint as a picked word in the reader.
    picked: { backgroundColor: colors.selected, fontWeight: '600' },
    help: { marginTop: spacing.md, fontSize: 14, lineHeight: 20, color: colors.muted },
    suggestions: {
      marginTop: spacing.xs,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    suggestion: { paddingHorizontal: 12, paddingVertical: 10 },
    suggestionText: { fontSize: 15, color: colors.text },
    fieldError: { marginTop: spacing.xs, color: colors.danger, fontSize: 14, lineHeight: 20 },
    error: { marginTop: spacing.md, color: colors.danger, fontSize: 14, lineHeight: 20 },
    bar: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
    },
    auto: {
      marginTop: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    autoLabel: { fontSize: 12, color: colors.muted },
    autoWord: { marginTop: 2, fontSize: 16, fontWeight: '600', color: colors.text },
    autoSentence: { marginTop: 2, fontSize: 14, lineHeight: 20, color: colors.text },
    word: { fontFamily: readingFont, fontSize: 20, fontWeight: '700', color: colors.text },
    savedLine: { fontSize: 15, color: colors.text },
    row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    flex: { flex: 1 },
    label: { marginTop: spacing.md, marginBottom: spacing.xs },
    multiline: { maxHeight: 120 },
    link: { alignSelf: 'flex-start' },
    spaced: { marginTop: spacing.lg },
    next: { marginTop: spacing.sm },
  });
