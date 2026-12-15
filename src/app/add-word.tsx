import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';

import { colors, spacing } from '@/components/theme';
import { useDb } from '@/db/DbProvider';
import { saveWord } from '@/db/savedWords';
import { findPhrase } from '@/reader/selection';

/** Manual entry for words from the user's own printed book. */
export default function AddWordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const db = useDb();

  const [word, setWord] = useState('');
  const [sentence, setSentence] = useState('');
  const [source, setSource] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    const cleanSentence = sentence.replace(/\s+/g, ' ').trim();
    if (!word.trim()) return setError(t('addWord.errorWord'));
    if (!cleanSentence) return setError(t('addWord.errorSentence'));
    const selection = findPhrase(cleanSentence, word);
    if (!selection) return setError(t('addWord.errorNotInSentence'));

    setSaving(true);
    try {
      const result = await saveWord(db, {
        ...selection,
        sentence: cleanSentence,
        sourceType: 'manual',
        sourceLabel: source,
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
        <Text style={styles.label}>{t('addWord.word')}</Text>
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

        <Text style={styles.label}>{t('addWord.sentence')}</Text>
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

        <Text style={styles.label}>{t('addWord.source')}</Text>
        <TextInput style={styles.input} value={source} onChangeText={setSource} />

        <Text style={styles.label}>{t('addWord.note')}</Text>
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: spacing.md },
  input: {
    marginTop: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  error: { marginTop: spacing.md, color: colors.danger, fontSize: 14, lineHeight: 20 },
  button: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 14,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
});
