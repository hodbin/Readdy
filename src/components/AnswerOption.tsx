import { Pressable, StyleSheet, Text } from 'react-native';

import { readingFont, spacing, useThemed, type Palette } from './theme';
import { PRESS_DELAY } from '@/components/pressDelay';

interface Props {
  label: string;
  /** After answering: the right option, the wrong one that was picked, or neither. */
  state?: 'right' | 'wrong' | null;
  /** English, set in the reading font. */
  reading?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}

/** One option of a question, in review and in a quiz alike. */
export function AnswerOption({ label, state, reading, disabled, onPress }: Props) {
  const { colors, styles } = useThemed(makeStyles);
  return (
    <Pressable
      style={[styles.box, state === 'right' && styles.right, state === 'wrong' && styles.wrong]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      unstable_pressDelay={PRESS_DELAY}
      android_ripple={{ color: colors.selected }}
    >
      <Text style={[styles.label, reading && styles.reading]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: {
      minHeight: 48,
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.inset,
      borderRadius: 24,
      backgroundColor: colors.inset,
      paddingHorizontal: spacing.md + 4,
      paddingVertical: 12,
    },
    right: { borderColor: colors.success, backgroundColor: colors.successTint },
    wrong: { borderColor: colors.danger, backgroundColor: colors.dangerTint },
    label: { fontSize: 16, lineHeight: 22, color: colors.text },
    reading: { fontFamily: readingFont, lineHeight: 23 },
  });
