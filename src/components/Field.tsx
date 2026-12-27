import type { ComponentProps } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { radius, useThemed, type Palette } from './theme';

/** The app's text field: a sunken box. A `multiline` one is taller and starts at the top. */
export function Field({ style, multiline, ...rest }: ComponentProps<typeof TextInput>) {
  const { colors, styles } = useThemed(makeStyles);
  return (
    <TextInput
      multiline={multiline}
      placeholderTextColor={colors.muted}
      {...rest}
      style={[styles.field, multiline && styles.tall, style]}
    />
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    field: {
      minHeight: 44,
      backgroundColor: colors.inset,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 16,
      color: colors.text,
    },
    tall: { minHeight: 72, textAlignVertical: 'top' },
  });
