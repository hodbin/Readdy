import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { preparedMeaning } from '@/content/meaning';
import type { SavedWord } from '@/db/savedWords';

import { HighlightedSentence } from './HighlightedSentence';
import { SpeakButton } from './SpeakButton';
import { spacing, useThemed, type Palette, radius, readingFont } from './theme';
import { caps } from '@/i18n/caps';

interface Props {
  /** The entry to show; the sheet must be remounted (keyed) per entry. */
  word: SavedWord;
  /** Shown only when the entry comes from an in-app text that can be opened. */
  onOpenText?: () => void;
  onSaveNote: (note: string) => void;
  onClose: () => void;
  /** Review controls, shown when given: whether the word is currently not asked. */
  suspended?: boolean;
  onToggleSuspended?: () => void;
  onReset?: () => void;
  /** Shown as a quiet link when given; the caller asks before deleting. */
  onDelete?: () => void;
}

/** Bottom sheet for one saved word: its sentence, an editable note, a link to the text. */
export function WordSheet({
  word,
  onOpenText,
  onSaveNote,
  onClose,
  suspended,
  onToggleSuspended,
  onReset,
  onDelete,
}: Props) {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const [note, setNote] = useState(word.note ?? '');
  const changed = note.trim() !== (word.note ?? '');
  const prepared = preparedMeaning(word);

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.wordRow}>
            <Text style={[styles.word, styles.flex]}>{word.surface}</Text>
            <SpeakButton text={word.surface} />
          </View>
          <HighlightedSentence
            sentence={word.sentence}
            spans={word.spans}
            style={styles.sentence}
          />

          {prepared && (
            <>
              <Text style={styles.label}>{caps(t('wordSheet.meaning'))}</Text>
              <Text style={styles.prepared}>{prepared}</Text>
            </>
          )}
          <Text style={styles.label}>{caps(t('wordSheet.note'))}</Text>
          <TextInput
            style={styles.input}
            value={note}
            onChangeText={setNote}
            placeholder={t('wordSheet.notePlaceholder')}
            placeholderTextColor={colors.muted}
            multiline
          />

          {(onToggleSuspended || onReset || onDelete) && (
            <View style={styles.links}>
              {onToggleSuspended && (
                <Pressable onPress={onToggleSuspended} hitSlop={8}>
                  <Text style={styles.link}>
                    {t(suspended ? 'wordSheet.resume' : 'wordSheet.suspend')}
                  </Text>
                </Pressable>
              )}
              {onReset && (
                <Pressable onPress={onReset} hitSlop={8}>
                  <Text style={styles.link}>{t('wordSheet.reset')}</Text>
                </Pressable>
              )}
              {onDelete && (
                <Pressable onPress={onDelete} hitSlop={8}>
                  <Text style={[styles.link, styles.danger]}>{t('wordSheet.delete')}</Text>
                </Pressable>
              )}
            </View>
          )}

          <View style={styles.buttons}>
            {onOpenText && (
              <Pressable style={[styles.button, styles.secondary]} onPress={onOpenText}>
                <Text style={styles.secondaryText}>{t('wordSheet.openText')}</Text>
              </Pressable>
            )}
            <Pressable
              style={[styles.button, styles.primary]}
              onPress={() => (changed ? onSaveNote(note) : onClose())}
            >
              <Text style={styles.primaryText}>
                {t(changed ? 'wordSheet.save' : 'wordSheet.close')}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    fill: { flex: 1, justifyContent: 'flex-end' },
    backdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colors.backdrop,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: spacing.lg,
      paddingBottom: spacing.lg + spacing.sm,
    },
    wordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    flex: { flex: 1 },
    links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.md },
    danger: { color: colors.danger },
    link: { color: colors.text, fontSize: 14, textDecorationLine: 'underline' },
    word: { fontFamily: readingFont, fontSize: 24, fontWeight: '700', color: colors.text },
    sentence: {
      marginTop: spacing.sm,
      fontFamily: readingFont,
      fontSize: 17,
      lineHeight: 26,
      color: colors.text,
    },
    prepared: { fontSize: 16, color: colors.text, marginTop: spacing.xs },
    label: {
      marginTop: spacing.lg,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
    },
    input: {
      marginTop: spacing.sm,
      minHeight: 64,
      textAlignVertical: 'top',
      backgroundColor: colors.inset,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      color: colors.text,
    },
    buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    button: { flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: radius.md },
    primary: { backgroundColor: colors.primary },
    primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
    secondary: { borderWidth: 1, borderColor: colors.border },
    secondaryText: { color: colors.text, fontSize: 16 },
  });
