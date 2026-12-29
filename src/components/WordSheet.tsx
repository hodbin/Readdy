import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { preparedMeaning } from '@/content/meaning';
import type { SavedWord } from '@/db/savedWords';

import { Button } from './Button';
import { Field } from './Field';
import { HighlightedSentence } from './HighlightedSentence';
import { SectionLabel } from './SectionLabel';
import { SpeakButton } from './SpeakButton';
import { TextLink } from './TextLink';
import { spacing, useThemed, type Palette, radius, readingFont } from './theme';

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
  const { styles } = useThemed(makeStyles);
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
              <SectionLabel>{t('wordSheet.meaning')}</SectionLabel>
              <Text style={styles.prepared}>{prepared}</Text>
            </>
          )}
          <SectionLabel>{t('wordSheet.note')}</SectionLabel>
          <Field
            style={styles.input}
            value={note}
            onChangeText={setNote}
            placeholder={t('wordSheet.notePlaceholder')}
            multiline
          />

          {(onToggleSuspended || onReset || onDelete) && (
            <View style={styles.links}>
              {onToggleSuspended && (
                <TextLink
                  label={t(suspended ? 'wordSheet.resume' : 'wordSheet.suspend')}
                  onPress={onToggleSuspended}
                />
              )}
              {onReset && <TextLink label={t('wordSheet.reset')} onPress={onReset} />}
              {onDelete && (
                <TextLink
                  label={t('wordSheet.delete')}
                  tone="danger"
                  style={styles.last}
                  onPress={onDelete}
                />
              )}
            </View>
          )}

          <View style={styles.buttons}>
            {onOpenText && (
              <Button
                kind="secondary"
                label={t('wordSheet.openText')}
                style={styles.flex}
                onPress={onOpenText}
              />
            )}
            <Button
              label={t(changed ? 'wordSheet.save' : 'wordSheet.close')}
              style={styles.flex}
              onPress={() => (changed ? onSaveNote(note) : onClose())}
            />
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
    // The one that deletes stands apart from the others, at the end of the row.
    last: { marginLeft: 'auto' },
    links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, marginTop: spacing.xs },
    input: { marginTop: spacing.sm },
    word: { fontFamily: readingFont, fontSize: 24, fontWeight: '700', color: colors.text },
    sentence: {
      marginTop: spacing.sm,
      fontFamily: readingFont,
      fontSize: 17,
      lineHeight: 26,
      color: colors.text,
    },
    prepared: { fontSize: 16, color: colors.text, marginTop: spacing.xs },
    buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  });
