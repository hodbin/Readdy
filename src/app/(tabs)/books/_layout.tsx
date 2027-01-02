import { Stack } from 'expo-router/stack';

import { ScreenFade } from '@/components/ScreenFade';
import { useTheme } from '@/components/theme';

export const unstable_settings = { initialRouteName: 'index' };

/**
 * The books tab is a stack of its own, so that a book opens inside the tab
 * and the tab bar stays (the owner, 2026-12-31). The header is the tab's.
 */
export default function BooksLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenLayout={({ navigation, children }) => (
        <ScreenFade navigation={navigation}>{children}</ScreenFade>
      )}
      screenOptions={{
        headerShown: false,
        animation: 'none',
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
