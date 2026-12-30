import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SectionLabel } from '@/components/SectionLabel';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { spacing, useThemed, type Palette, radius } from '@/components/theme';
import { ALL_TEXTS, isVisible, SHOW_DRAFTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import { listSourceLabels, saveWord } from '@/db/savedWords';
import { findPhrase } from '@/reader/selection';
import { suggestSources } from '@/words/suggest';
import { PRESS_DELAY } from '@/components/pressDelay';

const TEXT_TITLES = ALL_TEXTS.filter((text) => isVisible(text, SHOW_DRAFTS)).map(
  (text) => text.title,
);

/** Manual entry for words from the user's own printed book. */
export default function AddWordScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const db = useDb();

  const [word, setWord] = useState('');
  const [sentence, setSentence] = useState('');
  const [source, setSource] = useState('');
  const [note, setNote] = useState('');
  const [error, setErrorText] = useState<string | null>(null);
  /** The field a complaint is about: it is shown right under that field. */
  const [errorAt, setErrorAt] = useState<'word' | 'sentence' | 'form'>('form');
  const setError = (text: string | null, at: 'word' | 'sentence' | 'form' = 'form') => {
    setErrorText(text);
    setErrorAt(at);
  };
  const [saving, setSaving] = useState(false);
  const [sourceFocused, setSourceFocused] = useState(false);
  const [usedLabels, setUsedLabels] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    listSourceLabels(db)
      .then((labels) => {
        if (!cancelled) setUsedLabels(labels);
      })
      .catch(() => {
        // Suggestions are optional; the form works without them.
      });
    return () => {
      cancelled = true;
    };
  }, [db]);

  // Books the user typed before come first, then the in-app text titles.
  const suggestions = useMemo(
    () => (sourceFocused ? suggestSources(source, [...usedLabels, ...TEXT_TITLES]) : []),
    [sourceFocused, source, usedLabels],
  );

  const onSave = async () => {
    const cleanSentence = sentence.replace(/\s+/g, ' ').trim();
    if (!word.trim()) return setError(t('addWord.errorWord'), 'word');
    if (!cleanSentence) return setError(t('addWord.errorSentence'), 'sentence');
    const selection = findPhrase(cleanSentence, word);
    if (!selection) return setError(t('addWord.errorNotInSentence'), 'sentence');

    const sourceName = source.replace(/\s+/g, ' ').trim().toLowerCase();
    const matchingText = ALL_TEXTS.find(
      (text) => isVisible(text, SHOW_DRAFTS) && text.title.toLowerCase() === sourceName,
    );

    setSaving(true);
    try {
      const result = await saveWord(db, {
        ...selection,
        sentence: cleanSentence,
        sourceType: 'manual',
        // A name that is an in-app text's title files the word under that text.
        ...(matchingText
          ? { sourceTextId: matchingText.id }
          : { sourceLabel: source.replace(/\s+/g, ' ') }),
        note,
      });
      if (!result.created) {
        setError(t('addWord.alreadySaved'));
        return;
      }
      router.back();
    } catch {
      setError(t('addWord.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={80}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SectionLabel>{t('addWord.word')}</SectionLabel>
        <Field
          style={styles.field}
          value={word}
          onChangeText={(value) => {
            setWord(value);
            setError(null);
          }}
          placeholder={t('addWord.wordPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {error && errorAt === 'word' && <Text style={styles.fieldError}>{error}</Text>}

        <SectionLabel>{t('addWord.sentence')}</SectionLabel>
        <Field
          style={styles.field}
          value={sentence}
          onChangeText={(value) => {
            setSentence(value);
            setError(null);
          }}
          placeholder={t('addWord.sentencePlaceholder')}
          multiline
        />
        {error && errorAt === 'sentence' && <Text style={styles.fieldError}>{error}</Text>}

        <SectionLabel>{t('addWord.note')}</SectionLabel>
        <Field style={styles.field} value={note} onChangeText={setNote} />

        <SectionLabel>{t('addWord.source')}</SectionLabel>
        <Field
          style={styles.field}
          value={source}
          onChangeText={setSource}
          onFocus={() => setSourceFocused(true)}
          // Hide a moment later, so a tap on a suggestion still lands on it.
          onBlur={() => setTimeout(() => setSourceFocused(false), 150)}
          placeholder={t('addWord.sourcePlaceholder')}
        />
        {suggestions.length > 0 && (
          <View style={styles.suggestions}>
            {suggestions.map((name) => (
              <Pressable
                key={name}
                style={styles.suggestion}
                unstable_pressDelay={PRESS_DELAY}
                android_ripple={{ color: colors.border }}
                onPress={() => {
                  setSource(name);
                  setSourceFocused(false);
                }}
              >
                <Text style={styles.suggestionText}>{name}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {error && errorAt === 'form' && <Text style={styles.error}>{error}</Text>}

        <Button
          label={t('addWord.save')}
          style={styles.button}
          disabled={saving}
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
    suggestions: {
      marginTop: spacing.xs,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    suggestion: { paddingHorizontal: 12, paddingVertical: 10 },
    suggestionText: { fontSize: 15, color: colors.text },
    button: { marginTop: spacing.xl },
    field: { marginTop: spacing.sm },
    fieldError: { marginTop: spacing.xs, color: colors.danger, fontSize: 14, lineHeight: 20 },
    error: { marginTop: spacing.md, color: colors.danger, fontSize: 14, lineHeight: 20 },
  });
