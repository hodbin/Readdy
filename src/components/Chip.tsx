import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, useThemed, type Palette } from './theme';

interface Props {
  label: string;
  selected: boolean;
  onPress?: () => void;
  /** Without an outline while not chosen: for a row that stands under another row of chips. */
  plain?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * One choice of a few. The chosen one is filled with ink: that is what
 * "selected" looks like everywhere in the app.
 */
export function Chip({
  label,
  selected,
  onPress,
  plain,
  disabled,
  style,
  accessibilityLabel,
}: Props) {
  const { styles } = useThemed(makeStyles);
  return (
    <Pressable
      style={[styles.touch, style]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled: !!disabled }}
    >
      <View style={[styles.pill, plain && styles.plain, selected && styles.on]}>
        <Text
          style={[styles.label, disabled && styles.off, selected && styles.labelOn]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    // The finger gets 44; the pill inside stays small.
    // A long label (a text's title) is cut, never wider than its row.
    touch: { minHeight: 44, justifyContent: 'center', maxWidth: '100%', flexShrink: 1 },
    pill: {
      minWidth: 44,
      paddingVertical: 6,
      paddingHorizontal: 13,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
    },
    plain: { borderColor: 'transparent', paddingHorizontal: 11 },
    on: { backgroundColor: colors.text, borderColor: colors.text },
    label: { fontSize: 14, color: colors.text, textAlign: 'center' },
    labelOn: { color: colors.background, fontWeight: '600' },
    off: { color: colors.muted },
  });
