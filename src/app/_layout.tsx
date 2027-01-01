import '@/i18n';

import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useGutter } from '@/components/column';
import { readingFont, ThemeProvider, useTheme } from '@/components/theme';
import { DbProvider } from '@/db/DbProvider';
import { noteTouch } from '@/reader/openTimes';
import { useAutoUpdate } from '@/updates/useAutoUpdate';

function Screens() {
  const { colors, dark } = useTheme();
  const { t } = useTranslation();
  const gutter = useGutter();
  // The tabs and the reader take the whole width and set their own column.
  const whole = { backgroundColor: colors.background };
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily: readingFont, fontWeight: '600' },
          headerShadowVisible: false,
          // On a tablet a screen is a column in the middle, not the whole width.
          contentStyle: { backgroundColor: colors.background, paddingHorizontal: gutter },
          // Every screen changes with a short fade (a trial, the owner
          // 2026-12-31); never a slide, which would read like a page turn.
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: whole }} />
        <Stack.Screen name="welcome" options={{ title: t('welcome.title') }} />
        {/* The reader draws its own header. Switched off here, not by the screen:
            the phone's header stood for a frame while a text was being found,
            and taking it away resized the screen (a black band at the bottom). */}
        <Stack.Screen
          name="reader/[id]"
          options={{ title: '', headerShown: false, contentStyle: whole }}
        />
        <Stack.Screen name="quiz/[id]" options={{ title: t('quiz.title') }} />
        <Stack.Screen name="add-word" options={{ title: t('addWord.title') }} />
        <Stack.Screen name="import" options={{ title: t('import.title') }} />
        <Stack.Screen name="capture" options={{ title: t('capture.title') }} />
        <Stack.Screen name="summary" options={{ title: t('summary.title') }} />
        <Stack.Screen name="backup" options={{ title: t('backup.title') }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useAutoUpdate();
  return (
    <DbProvider>
      <ThemeProvider>
        {/* When a touch ended: the reader measures from it how long a text takes to open. */}
        <View style={styles.app} onTouchEnd={() => noteTouch(Date.now())}>
          <Screens />
        </View>
      </ThemeProvider>
    </DbProvider>
  );
}

const styles = StyleSheet.create({ app: { flex: 1 } });
