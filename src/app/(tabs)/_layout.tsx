import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { Text, type ColorValue } from 'react-native';

import { colors } from '@/components/theme';

function TabGlyph({ glyph, color }: { glyph: string; color: ColorValue }) {
  return <Text style={{ color, fontSize: 18, fontWeight: '700' }}>{glyph}</Text>;
}

export default function TabsLayout() {
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.texts'),
          tabBarIcon: ({ color }) => <TabGlyph glyph="¶" color={color} />,
        }}
      />
      <Tabs.Screen
        name="words"
        options={{
          title: t('tabs.words'),
          tabBarIcon: ({ color }) => <TabGlyph glyph="Aa" color={color} />,
        }}
      />
    </Tabs>
  );
}
