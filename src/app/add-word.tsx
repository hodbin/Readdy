import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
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

import { spacing, useThemed, type Palette, radius } from '@/components/theme';
import { ALL_TEXTS, isVisible, SHOW_DRAFTS } from '@/content';
import { useDb } from '@/db/DbProvider';
import { listSourceLabels, saveWord } from '@/db/savedWords';
import { findPhrase } from '@/reader/selection';
import { suggestSources } from '@/words/suggest';
import { caps } from '@/i18n/caps';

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
  const [error, setError] = useState<string | null>(null);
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
    if (!word.trim()) return setError(t('addWord.errorWord'));
    if (!cleanSentence) return setError(t('addWord.errorSentence'));
    const selection = findPhrase(cleanSentence, word);
    if (!selection) return setError(t('addWord.errorNotInSentence'));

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
        <Text style={styles.label}>{caps(t('addWord.source'))}</Text>
        <TextInput
          style={styles.input}
          value={source}
          onChangeText={setSource}
          onFocus={() => setSourceFocused(true)}
          // Hide a moment later, so a tap on a suggestion still lands on it.
          onBlur={() => setTimeout(() => setSourceFocused(false), 150)}
          placeholder={t('addWord.sourcePlaceholder')}
          placeholderTextColor={colors.muted}
        />
        {suggestions.length > 0 && (
          <View style={styles.suggestions}>
            {suggestions.map((name) => (
              <Pressable
                key={name}
                style={styles.suggestion}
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

        <Text style={styles.label}>{caps(t('addWord.word'))}</Text>
        <TextInput
          style={styles.input}
          value={word}
          onChangeText={(value) => {
            setWord(value);
            setError(null);
          }}
          placeholder={t('addWord.wordPlaceholder')}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
        />

        <Text style={styles.label}>{caps(t('addWord.sentence'))}</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={sentence}
          onChangeText={(value) => {
            setSentence(value);
            setError(null);
          }}
          placeholder={t('addWord.sentencePlaceholder')}
          placeholderTextColor={colors.muted}
          multiline
        />

        <Text style={styles.label}>{caps(t('addWord.note'))}</Text>
        <TextInput style={styles.input} value={note} onChangeText={setNote} />

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={[styles.button, saving && styles.buttonDisabled]}
          onPress={onSave}
          disabled={saving}
        >
          <Text style={styles.buttonText}>{t('addWord.save')}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg },
    label: {
      marginTop: spacing.lg,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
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
    suggestions: {
      marginTop: spacing.xs,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    suggestion: { paddingHorizontal: 12, paddingVertical: 10 },
    suggestionText: { fontSize: 15, color: colors.text },
    multiline: { minHeight: 96, textAlignVertical: 'top' },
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
