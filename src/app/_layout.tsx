import '@/i18n';

import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { readingFont, ThemeProvider, useTheme } from '@/components/theme';
import { DbProvider } from '@/db/DbProvider';
import { useAutoUpdate } from '@/updates/useAutoUpdate';

function Screens() {
  const { colors, dark } = useTheme();
  const { t } = useTranslation();
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily: readingFont, fontWeight: '600' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
          // Screens change at once, like a page turn on an e-reader: no slide, no fade.
          animation: 'none',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ title: t('welcome.title') }} />
        <Stack.Screen name="reader/[id]" options={{ title: '' }} />
        <Stack.Screen name="own-book/[id]" options={{ title: t('ownBook.title') }} />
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
        <Screens />
      </ThemeProvider>
    </DbProvider>
  );
}
