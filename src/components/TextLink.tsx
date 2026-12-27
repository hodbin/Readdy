import {
  Pressable,
  StyleSheet,
  Text,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useThemed, type Palette } from './theme';

interface Props {
  label: string;
  tone?: 'text' | 'muted' | 'danger';
  disabled?: boolean;
  onPress?: (event: GestureResponderEvent) => void;
  /** Where the link stands: margins and alignment. */
  style?: StyleProp<ViewStyle>;
}

/**
 * A quiet action written as underlined words. An underline means this and
 * nothing else in the app, except on a saved word of a text.
 */
export function TextLink({ label, tone = 'text', disabled, onPress, style }: Props) {
  const { styles } = useThemed(makeStyles);
  return (
    <Pressable
      style={[styles.box, style]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Text style={[styles.label, styles[tone], disabled && styles.off]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: { minHeight: 44, justifyContent: 'center' },
    label: { fontSize: 14, textDecorationLine: 'underline' },
    text: { color: colors.text },
    muted: { color: colors.muted },
    danger: { color: colors.danger },
    off: { color: colors.muted, textDecorationLine: 'none' },
  });
