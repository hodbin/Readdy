import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Pressable } from 'react-native';

import { spacing, useTheme } from './theme';

/**
 * For a screen that opens inside a tab's own stack: while it is shown the
 * tab's header has a way back, and a press on the tab leads to the tab's
 * first screen.
 */
export function useTabBack(label: string): void {
  const navigation = useNavigation();
  const { colors } = useTheme();
  useFocusEffect(
    useCallback(() => {
      const tabs = navigation.getParent();
      tabs?.setOptions({
        headerLeft: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            style={{
              width: 44,
              height: 44,
              marginLeft: spacing.sm,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
        ),
        headerTitleContainerStyle: { marginLeft: 0 },
      });
      return () =>
        tabs?.setOptions({
          headerLeft: undefined,
          headerTitleContainerStyle: { marginLeft: spacing.lg },
        });
    }, [navigation, label, colors]),
  );
  useEffect(() => {
    const tabs = navigation.getParent();
    return tabs?.addListener('tabPress' as never, () => {
      (navigation as unknown as { popToTop: () => void }).popToTop();
    });
  }, [navigation]);
}
