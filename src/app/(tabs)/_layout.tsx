import { Tabs } from 'expo-router/js-tabs';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import { dateLocale } from '@/i18n/locale';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter, type Href } from 'expo-router';
import { Pressable, View, type ColorValue } from 'react-native';

import { columnStyle, useGutter } from '@/components/column';
import { readingFont, spacing, useTheme } from '@/components/theme';
import { useDb } from '@/db/DbProvider';
import { getProfile } from '@/db/profileStore';
import { getReviewQueue } from '@/db/reviewCards';
import { loadReviewSettings } from '@/db/reviewSettings';
import { syncReminders } from '@/device/reminders';
import { setDueCount, useDueCount } from '@/review/dueStore';

/** How long one tab takes to fade into another. */
const TAB_FADE_MS = 180;

type IconName = ComponentProps<typeof Ionicons>['name'];

/** An icon in the header that opens another screen. */
function HeaderLink({ href, icon, label }: { href: Href; icon: IconName; label: string }) {
  const { colors } = useTheme();
  return (
    <Link href={href} asChild>
      <Pressable
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md }}
      >
        <Ionicons name={icon} size={22} color={colors.text} />
      </Pressable>
    </Link>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const gutter = useGutter();
  const { t } = useTranslation();
  const db = useDb();
  const dueCount = useDueCount();
  // Not asked yet: the three questions come before the tabs, once.
  const [unasked] = useState(() => getProfile() === null);
  const router = useRouter();
  useEffect(() => {
    if (unasked) router.replace('/welcome');
  }, [unasked, router]);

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

  const settingsLink = () => (
    <HeaderLink href="/settings" icon="settings-outline" label={t('words.settings')} />
  );
  const tabIcon = (name: IconName) => {
    const TabIcon = ({ color, size }: { color: ColorValue; size: number }) => (
      <Ionicons name={name} size={size - 2} color={color as string} />
    );
    return TabIcon;
  };

  if (unasked) return null;

  return (
    <Tabs
      screenListeners={{ focus: refreshDue }}
      screenOptions={{
        // All the tabs are built at the start: built on the first visit, a
        // tab was seen being laid out (the owner, 2026-12-22).
        lazy: false,
        // A tab fades into the next one (a trial, the owner 2026-12-31).
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: TAB_FADE_MS } },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: readingFont, fontWeight: '600' },
        headerShadowVisible: false,
        headerRight: settingsLink,
        // The title and the last icon stand on the lines of the content under them.
        headerTitleContainerStyle: { marginLeft: spacing.lg },
        headerRightContainerStyle: { paddingRight: spacing.sm },
        // On a tablet a tab is a column in the middle, not the whole width;
        // its header lies inside the column too.
        sceneStyle: [{ backgroundColor: colors.background }, columnStyle(gutter)],
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          elevation: 0,
        },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12 },
        // Beside the icon, not on it.
        tabBarBadgeStyle: {
          backgroundColor: colors.text,
          color: colors.background,
          fontSize: 12,
          marginLeft: 8,
          marginTop: -2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          // The day, not the app's name (the owner, 2027-01-01).
          headerTitle: new Date().toLocaleDateString(dateLocale(), {
            day: 'numeric',
            month: 'long',
            weekday: 'long',
          }),
          tabBarIcon: tabIcon('home-outline'),
        }}
      />
      <Tabs.Screen
        name="texts"
        options={{ title: t('tabs.texts'), tabBarIcon: tabIcon('book-outline') }}
      />
      <Tabs.Screen
        name="books"
        options={{ title: t('tabs.books'), tabBarIcon: tabIcon('library-outline') }}
      />
      <Tabs.Screen
        name="review"
        options={{
          title: t('tabs.review'),
          tabBarIcon: tabIcon('layers-outline'),
          tabBarBadge: dueCount > 0 ? dueCount : undefined,
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              <HeaderLink href="/summary" icon="stats-chart-outline" label={t('summary.title')} />
              {settingsLink()}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="words"
        options={{
          title: t('tabs.words'),
          tabBarIcon: tabIcon('bookmark-outline'),
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              <HeaderLink href="/backup" icon="share-outline" label={t('words.backup')} />
              {settingsLink()}
            </View>
          ),
        }}
      />
    </Tabs>
  );
}
