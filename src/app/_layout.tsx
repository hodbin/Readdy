import '@/i18n';

import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { colors } from '@/components/theme';
import { DbProvider } from '@/db/DbProvider';
import { useAutoUpdate } from '@/updates/useAutoUpdate';

export default function RootLayout() {
  const { t } = useTranslation();
  useAutoUpdate();
  return (
    <DbProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="reader/[id]" options={{ title: '' }} />
        <Stack.Screen name="add-word" options={{ title: t('addWord.title') }} />
        <Stack.Screen name="backup" options={{ title: t('backup.title') }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
      </Stack>
    </DbProvider>
  );
}
