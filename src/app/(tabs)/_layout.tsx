import { Tabs } from 'expo-router/js-tabs';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'expo-router';
import { Text, type ColorValue } from 'react-native';

import { colors, spacing } from '@/components/theme';
import { useDb } from '@/db/DbProvider';
import { getReviewQueue } from '@/db/reviewCards';
import { loadReviewSettings } from '@/db/reviewSettings';
import { syncReminders } from '@/device/reminders';
import { setDueCount, useDueCount } from '@/review/dueStore';

function TabGlyph({ glyph, color }: { glyph: string; color: ColorValue }) {
  return <Text style={{ color, fontSize: 18, fontWeight: '700' }}>{glyph}</Text>;
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const db = useDb();
  const dueCount = useDueCount();

  // Keeps the badge on the review tab current: at launch and on every tab change.
  const refreshDue = useCallback(() => {
    loadReviewSettings(db)
      .then((settings) => getReviewQueue(db, Date.now(), settings.newPerDay))
      .then((items) => setDueCount(items.length))
      .catch(() => {});
  }, [db]);
  useEffect(refreshDue, [refreshDue]);

  // Plans the coming reminders each time the app is opened.
  useEffect(() => {
    void syncReminders(db, {
      title: t('reminder.title'),
      body: t('reminder.body'),
      channelName: t('reminder.channel'),
    });
  }, [db, t]);

  return (
    <Tabs
      screenListeners={{ focus: refreshDue }}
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
        name="review"
        options={{
          title: t('tabs.review'),
          tabBarIcon: ({ color }) => <TabGlyph glyph="↻" color={color} />,
          tabBarBadge: dueCount > 0 ? dueCount : undefined,
          headerRight: () => (
            <Link
              href="/settings"
              style={{ color: colors.primary, padding: spacing.md, fontSize: 15 }}
            >
              {t('words.settings')}
            </Link>
          ),
        }}
      />
      <Tabs.Screen
        name="words"
        options={{
          title: t('tabs.words'),
          headerRight: () => (
            <Link
              href="/backup"
              style={{ color: colors.primary, padding: spacing.md, fontSize: 15 }}
            >
              {t('words.backup')}
            </Link>
          ),
          tabBarIcon: ({ color }) => <TabGlyph glyph="Aa" color={color} />,
        }}
      />
    </Tabs>
  );
}
