import { StyleSheet, View } from 'react-native';

import { spacing, useThemed, type Palette } from './theme';

/** How far a run of questions has come, 0 to 1: a thin line. */
export function ProgressLine({ fraction }: { fraction: number }) {
  const { styles } = useThemed(makeStyles);
  const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${percent}%` }]} />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    track: { height: 3, borderRadius: 2, backgroundColor: colors.border, marginTop: spacing.sm },
    fill: { height: 3, borderRadius: 2, backgroundColor: colors.primary },
  });
