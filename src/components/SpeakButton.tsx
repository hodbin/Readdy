import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { speakEnglish } from '@/device/speech';

import { useThemed, type Palette } from './theme';

interface Props {
  /** The English text to read aloud. */
  text: string;
  style?: StyleProp<ViewStyle>;
}

/** A small button that reads a word or sentence aloud. */
export function SpeakButton({ text, style }: Props) {
  const { colors, styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  return (
    <Pressable
      style={[styles.button, style]}
      onPress={() => speakEnglish(text)}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={t('common.listen')}
    >
      <Ionicons name="volume-medium-outline" size={20} color={colors.muted} />
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    button: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
  });
