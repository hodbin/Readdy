import { Tabs } from 'expo-router/js-tabs';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter, type Href } from 'expo-router';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ColorValue,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { columnStyle, useGutter } from '@/components/column';
import { useDisplayFont } from '@/components/displayFont';
import { mixHex } from '@/components/mix';
import { FLOAT_BAR, floatBarFoot } from '@/components/tabBarRoom';
import { museumHero, spacing, useTheme } from '@/components/theme';
import { useDb } from '@/db/DbProvider';
import { getProfile } from '@/db/profileStore';
import { getReviewQueue } from '@/db/reviewCards';
import { loadReviewSettings } from '@/db/reviewSettings';
import { syncReminders } from '@/device/reminders';
import { setDueCount, useDueCount } from '@/review/dueStore';

import { NATURE_FOREST } from '../../../content/nature';
import { WINTER_MOUNTAIN } from '../../../content/winter';

/** How long one tab takes to fade into another. */
const TAB_FADE_MS = 180;

type IconName = ComponentProps<typeof Ionicons>['name'];

/** The room of a tab's header under the status bar: the app's name small, the tab's title large. */
const HEADER = 84;

/** A tab's title: the app's name in small spaced capitals, the title large under it. */
function TabTitle({ children }: { children: string }) {
  const { colors, forest, scene } = useTheme();
  const display = useDisplayFont();
  const ink = scene?.ink ?? colors.text;
  return (
    <View>
      <Text style={{ fontSize: 10.5, letterSpacing: 3.2, color: forest ? ink : colors.muted }}>
        READDY
      </Text>
      <Text
        style={
          scene?.plain
            ? { fontSize: 28, lineHeight: 38, fontWeight: '700', letterSpacing: -0.5, color: ink }
            : { fontFamily: display, fontSize: 30, lineHeight: 38, color: ink }
        }
        numberOfLines={1}
        accessibilityRole="header"
      >
        {children}
      </Text>
    </View>
  );
}

/** An icon in the header that opens another screen. */
function HeaderLink({ href, icon, label }: { href: Href; icon: IconName; label: string }) {
  const { colors, scene } = useTheme();
  return (
    <Link href={href} asChild>
      <Pressable
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md }}
      >
        <Ionicons name={icon} size={22} color={scene?.ink ?? colors.text} />
      </Pressable>
    </Link>
  );
}

/** In the nature design the page under a tab's header begins with round corners, this high. */
const SHEET = 20;

/** The height of the museum design's tab bar, with its arches. */
const ARCHES = 74;

export default function TabsLayout() {
  const { colors, design, mono, forest, scene } = useTheme();
  const picture = design === 'winter' ? WINTER_MOUNTAIN : NATURE_FOREST;
  // A bar with round ends that stands clear of the screen's edges.
  const floating = mono || forest;
  const barColor = scene?.bar ?? colors.text;
  const barInk = scene?.ink ?? colors.onPrimary;
  const museum = design === 'museum';
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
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

  const tabs = (
    <Tabs
      screenListeners={{ focus: refreshDue }}
      screenOptions={{
        // All the tabs are built at the start: built on the first visit, a
        // tab was seen being laid out (the owner, 2026-12-22).
        lazy: false,
        // A tab fades into the next one (a trial, the owner 2026-12-31).
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: TAB_FADE_MS } },
        headerStyle: {
          backgroundColor: forest ? 'transparent' : colors.background,
          height: insets.top + HEADER + (forest ? SHEET : 0),
        },
        // The nature design: the header lies on the forest, and the page
        // begins under it with round corners.
        ...(scene && {
          headerBackground: () => (
            <View
              style={{
                flex: 1,
                justifyContent: 'flex-end',
                overflow: 'hidden',
                backgroundColor: scene.ground,
              }}
            >
              {/* The same picture as behind the tabs, so that the two meet. */}
              <Image
                source={picture}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: screen.height * scene.tall,
                }}
                resizeMode="cover"
              />
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: scene.veil,
                }}
              />
              <View
                style={{
                  height: SHEET,
                  backgroundColor: colors.background,
                  borderTopLeftRadius: Math.max(scene.corner, 18),
                  borderTopRightRadius: Math.max(scene.corner, 18),
                }}
              />
            </View>
          ),
          headerTitleContainerStyle: { marginLeft: spacing.lg, paddingBottom: SHEET },
          headerRightContainerStyle: { paddingRight: spacing.sm, paddingBottom: SHEET },
        }),
        headerTintColor: colors.text,
        headerTitle: TabTitle,
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        headerRight: settingsLink,
        // The title and the last icon stand on the lines of the content under them.
        headerTitleContainerStyle: { marginLeft: spacing.lg },
        headerRightContainerStyle: { paddingRight: spacing.sm },
        // On a tablet a tab is a column in the middle, not the whole width;
        // its header lies inside the column too.
        sceneStyle: [{ backgroundColor: colors.background }, columnStyle(gutter)],
        tabBarStyle: {
          backgroundColor: forest ? 'transparent' : colors.background,
          borderTopColor: colors.border,
          elevation: 0,
          ...(museum && { height: ARCHES + insets.bottom, paddingHorizontal: 4 }),
          // The main design's light look: a black bar with round ends that
          // stands clear of the screen's edges.
          ...(floating && {
            backgroundColor: barColor,
            borderTopWidth: 0,
            // It lies over the page, which shows around it (the owner,
            // 2027-01-03); the tabs leave room at their foot (`useTabBarRoom`).
            position: 'absolute' as const,
            left: FLOAT_BAR.side,
            right: FLOAT_BAR.side,
            bottom: floatBarFoot(insets.bottom),
            height: FLOAT_BAR.height,
            // The signs and their names stand in the middle of the bar.
            paddingTop: 3,
            paddingBottom: 0,
            borderRadius: FLOAT_BAR.radius,
          }),
        },
        // The museum design: every tab stands under an arch, the open one filled.
        ...(museum && {
          tabBarItemStyle: {
            marginTop: 8,
            marginHorizontal: 2,
            paddingTop: 3,
            borderWidth: 1,
            borderBottomWidth: 0,
            borderColor: colors.border,
            borderTopLeftRadius: 40,
            borderTopRightRadius: 40,
            overflow: 'hidden' as const,
          },
          tabBarActiveBackgroundColor: colors.text,
        }),
        tabBarActiveTintColor: museum ? museumHero.gilt : floating ? barInk : colors.primary,
        // On the black bar a tab that is not open is a grey between the bar and its lettering.
        tabBarInactiveTintColor: floating ? mixHex(barColor, barInk, 0.55) : colors.muted,
        tabBarLabelStyle: { fontSize: 12 },
        // Beside the icon, not on it.
        tabBarBadgeStyle: {
          backgroundColor: floating ? barInk : colors.primary,
          color: floating ? barColor : colors.onPrimary,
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
          // The home tab draws its own bar, of glass over its page.
          headerShown: false,
          // The nature design: the forest shows through the home tab's page.
          ...(forest && { sceneStyle: [{ backgroundColor: 'transparent' }, columnStyle(gutter)] }),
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
          // Its buttons stand at the foot: the whole tab ends above the floating bar.
          ...(floating && {
            sceneStyle: [
              {
                backgroundColor: colors.background,
                paddingBottom: FLOAT_BAR.height + FLOAT_BAR.gap + floatBarFoot(insets.bottom),
              },
              columnStyle(gutter),
            ],
          }),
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
  if (!scene) return tabs;
  // The nature design: a forest lies behind every tab, darker towards the foot.
  return (
    <View style={{ flex: 1, backgroundColor: scene.ground }}>
      <Image
        source={picture}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: `${scene.tall * 100}%`,
        }}
        resizeMode="cover"
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundImage: scene.gradient,
          },
        ]}
      />
      {tabs}
    </View>
  );
}
