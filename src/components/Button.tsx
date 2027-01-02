import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { radius, spacing, useThemed, type Palette } from './theme';
import { PRESS_DELAY } from '@/components/pressDelay';

/**
 * `primary`: the one main action of a screen. `secondary`: any other action.
 * `danger`: the confirming button of a destructive question. `dangerQuiet`: a
 * destructive action offered beside a main one.
 */
export type ButtonKind = 'primary' | 'secondary' | 'danger' | 'dangerQuiet';

interface Props {
  label: string;
  /** Said after the label in muted type: an interval, a count. */
  detail?: string;
  kind?: ButtonKind;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** A little lower and smaller: for a sheet that should cover little of the page. */
  compact?: boolean;
  disabled?: boolean;
  onPress?: (event: GestureResponderEvent) => void;
  /** Where the button stands: margins and flex. Never its look. */
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** The app's button: every screen takes its buttons from here. */
export function Button({
  label,
  detail,
  kind = 'primary',
  icon,
  compact,
  disabled,
  onPress,
  style,
  accessibilityLabel,
}: Props) {
  const { colors, styles } = useThemed(makeStyles);
  const filled = kind === 'primary' || kind === 'danger';
  const ink = disabled
    ? colors.muted
    : filled
      ? colors.onPrimary
      : kind === 'dangerQuiet'
        ? colors.danger
        : colors.text;
  return (
    <Pressable
      style={[
        styles.box,
        compact && styles.compact,
        styles[kind],
        disabled && filled && styles.filledOff,
        style,
      ]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      unstable_pressDelay={PRESS_DELAY}
      android_ripple={filled ? undefined : { color: colors.selected }}
    >
      {icon && <Ionicons name={icon} size={18} color={ink} />}
      <Text
        style={[
          styles.label,
          compact && styles.labelCompact,
          filled && styles.labelFilled,
          { color: ink },
        ]}
        numberOfLines={2}
      >
        {label}
        {detail ? (
          <Text style={filled || disabled ? undefined : styles.detail}>{` · ${detail}`}</Text>
        ) : null}
      </Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    compact: { minHeight: 44, paddingVertical: 0 },
    labelCompact: { fontSize: 15 },
    primary: { backgroundColor: colors.primary, borderColor: colors.primary },
    danger: { backgroundColor: colors.danger, borderColor: colors.danger },
    secondary: { borderColor: colors.border },
    dangerQuiet: { borderColor: colors.border },
    // One look for a button that cannot be pressed: muted words, no ink.
    filledOff: { backgroundColor: colors.border, borderColor: colors.border },
    label: { fontSize: 16, textAlign: 'center' },
    labelFilled: { fontWeight: '600' },
    detail: { color: colors.muted },
  });
