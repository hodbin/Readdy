import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { speakEnglish } from '@/device/speech';

import { colors } from './theme';

interface Props {
  /** The English text to read aloud. */
  text: string;
  style?: StyleProp<ViewStyle>;
}

/** A small button that reads a word or sentence aloud. */
export function SpeakButton({ text, style }: Props) {
  const { t } = useTranslation();
  return (
    <Pressable
      style={[styles.button, style]}
      onPress={() => speakEnglish(text)}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={t('common.listen')}
    >
      <Text style={styles.glyph}>🔊</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.selectedCard,
  },
  glyph: { fontSize: 16 },
});
