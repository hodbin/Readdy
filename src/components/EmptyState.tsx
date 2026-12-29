import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { readingFont, spacing, useThemed, type Palette } from './theme';

interface Props {
  title: string;
  /** One sentence on what to do next. */
  text?: string;
  /** One action at most: a button or a link. */
  children?: ReactNode;
}

/** What a list says when it has nothing to show: a title, one sentence, one action. */
export function EmptyState({ title, text, children }: Props) {
  const { styles } = useThemed(makeStyles);
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {children}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    box: { alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xl },
    title: { fontFamily: readingFont, fontSize: 22, color: colors.text, textAlign: 'center' },
    text: {
      marginTop: spacing.sm,
      fontSize: 15,
      lineHeight: 22,
      color: colors.muted,
      textAlign: 'center',
    },
  });
