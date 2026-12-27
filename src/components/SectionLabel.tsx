import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { caps } from '@/i18n/caps';

import { spacing, useThemed, type Palette } from './theme';

interface Props {
  children: string;
  /** With a line under it: the head of a list. Without: the name of what stands below. */
  rule?: boolean;
  style?: StyleProp<TextStyle>;
}

/** The small label in capitals that names a part of a screen. */
export function SectionLabel({ children, rule, style }: Props) {
  const { styles } = useThemed(makeStyles);
  return (
    <Text style={[styles.label, rule && styles.rule, style]} accessibilityRole="header">
      {caps(children)}
    </Text>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    label: {
      marginTop: spacing.lg,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
    },
    rule: {
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.text,
    },
  });
