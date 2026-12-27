import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import {
  THEME_PREFERENCES,
  useTheme,
  spacing,
  useThemed,
  type Palette,
  radius,
  readingFont,
} from '@/components/theme';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SHOW_DRAFTS } from '@/content';
import type { Profile } from '@/content/profile';
import { useDb } from '@/db/DbProvider';
import { getProfile } from '@/db/profileStore';
import { clearReadingHistory } from '@/db/readingPositions';
import { getSetting, setSetting } from '@/db/settings';
import {
  maxSettleWait,
  NO_SETTLE_TIMES,
  parseSettleTimes,
  SETTLE_SETTING,
  type SettleTimes,
} from '@/reader/settle';
import { parseSmoothness, slowShare, SMOOTH_SETTING, type Smoothness } from '@/reader/smooth';
import {
  loadReviewSettings,
  NEW_PER_DAY_OPTIONS,
  PRACTICE_SIZE_OPTIONS,
  saveReviewSettings,
  type ReviewSettings,
} from '@/db/reviewSettings';
import { requestReminderPermission, syncReminders } from '@/device/reminders';
import { caps } from '@/i18n/caps';

const REMINDER_STEP_MINUTES = 30;

export default function SettingsScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { preference, setPreference } = useTheme();
  const { t } = useTranslation();
  const db = useDb();
  const [askClear, setAskClear] = useState(false);
  const [historyCleared, setHistoryCleared] = useState(false);
  const [settings, setSettings] = useState<ReviewSettings | null>(null);
  const [denied, setDenied] = useState(false);
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(getProfile);
  // Read again when the screen of the three questions is left.
  useFocusEffect(useCallback(() => setProfile(getProfile()), []));

  const [settleTimes, setSettleTimes] = useState<SettleTimes | null>(null);
  const [smoothness, setSmoothness] = useState<Smoothness | null>(null);

  useEffect(() => {
    loadReviewSettings(db)
      .then(setSettings)
      .catch(() => {});
    if (SHOW_DRAFTS) {
      getSetting(db, SETTLE_SETTING)
        .then((stored) => setSettleTimes(parseSettleTimes(stored)))
        .catch(() => {});
      getSetting(db, SMOOTH_SETTING)
        .then((stored) => setSmoothness(parseSmoothness(stored)))
        .catch(() => {});
    }
  }, [db]);

  const resetSettleTimes = () => {
    setSettleTimes(NO_SETTLE_TIMES);
    setSetting(db, SETTLE_SETTING, JSON.stringify(NO_SETTLE_TIMES)).catch(() => {});
  };

  if (!settings) return null;

  const change = async (changes: Partial<ReviewSettings>) => {
    setSettings({ ...settings, ...changes });
    await saveReviewSettings(db, changes);
    if ('reminderOn' in changes || 'reminderHour' in changes || 'reminderMinute' in changes) {
      await syncReminders(db, {
        title: t('reminder.title'),
        body: t('reminder.body'),
        channelName: t('reminder.channel'),
      });
    }
  };

  const onToggleReminder = async (on: boolean) => {
    setDenied(false);
    if (on && !(await requestReminderPermission())) {
      setDenied(true);
      return;
    }
    await change({ reminderOn: on });
  };

  const shiftReminder = (minutes: number) => {
    const total =
      (settings.reminderHour * 60 + settings.reminderMinute + minutes + 24 * 60) % (24 * 60);
    void change({ reminderHour: Math.floor(total / 60), reminderMinute: total % 60 });
  };

  const options = (values: number[], current: number, onPick: (value: number) => void) => (
    <View style={styles.options}>
      {values.map((value) => (
        <Pressable
          key={value}
          style={[styles.option, value === current && styles.optionActive]}
          onPress={() => onPick(value)}
        >
          <Text style={[styles.optionText, value === current && styles.optionTextActive]}>
            {value}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.heading}>{caps(t('settings.reading'))}</Text>
      <Pressable
        style={styles.card}
        accessibilityRole="button"
        onPress={() => router.push('/welcome')}
      >
        <Text style={styles.label}>{t('settings.profile')}</Text>
        <Text style={styles.help}>
          {[
            profile?.level,
            ...(profile?.interests ?? []).map((interest) =>
              interest === 'story' ? t('texts.genre.story') : t(`texts.topic.${interest}`),
            ),
            profile?.goal ? t(`welcome.goals.${profile.goal}`) : null,
          ]
            .filter(Boolean)
            .join(' · ') || t('settings.profileNone')}
        </Text>
        <Text style={styles.help}>{t('settings.profileHelp')}</Text>
      </Pressable>
      <Pressable
        style={styles.card}
        accessibilityRole="button"
        onPress={() => {
          setHistoryCleared(false);
          setAskClear(true);
        }}
      >
        <Text style={styles.label}>{t('settings.clearHistory')}</Text>
        <Text style={styles.help}>
          {t(historyCleared ? 'settings.clearHistoryDone' : 'settings.clearHistoryHelp')}
        </Text>
      </Pressable>
      <ConfirmDialog
        visible={askClear}
        title={t('settings.clearHistoryTitle')}
        message={t('settings.clearHistoryMessage')}
        confirmLabel={t('settings.clearHistoryConfirm')}
        cancelLabel={t('words.cancel')}
        destructive
        onConfirm={() => {
          setAskClear(false);
          void clearReadingHistory(db).then(() => setHistoryCleared(true));
        }}
        onCancel={() => setAskClear(false)}
      />

      <Text style={styles.heading}>{caps(t('settings.review'))}</Text>
      <View style={styles.card}>
        <Text style={styles.label}>{t('settings.newPerDay')}</Text>
        <Text style={styles.help}>{t('settings.newPerDayHelp')}</Text>
        {options(NEW_PER_DAY_OPTIONS, settings.newPerDay, (v) => void change({ newPerDay: v }))}
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>{t('settings.practiceSize')}</Text>
        {options(
          PRACTICE_SIZE_OPTIONS,
          settings.practiceSize,
          (v) => void change({ practiceSize: v }),
        )}
      </View>
      <View style={[styles.card, styles.row]}>
        <Text style={[styles.label, styles.flex]}>{t('settings.haptics')}</Text>
        <Switch
          trackColor={{ false: colors.border, true: colors.text }}
          thumbColor={settings.haptics ? colors.background : colors.muted}
          value={settings.haptics}
          onValueChange={(v) => void change({ haptics: v })}
        />
      </View>
      <View style={[styles.card, styles.row]}>
        <Text style={[styles.label, styles.flex]}>{t('settings.listening')}</Text>
        <Switch
          trackColor={{ false: colors.border, true: colors.text }}
          thumbColor={settings.listening ? colors.background : colors.muted}
          value={settings.listening}
          onValueChange={(v) => void change({ listening: v })}
        />
      </View>

      <Text style={styles.heading}>{caps(t('settings.appearance'))}</Text>
      <View style={styles.card}>
        <Text style={styles.label}>{t('settings.theme')}</Text>
        <View style={styles.options}>
          {THEME_PREFERENCES.map((value) => (
            <Pressable
              key={value}
              style={[styles.option, value === preference && styles.optionActive]}
              onPress={() => setPreference(value)}
            >
              <Text style={[styles.optionText, value === preference && styles.optionTextActive]}>
                {t(`settings.themes.${value}`)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <Text style={styles.heading}>{caps(t('settings.reminder'))}</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={[styles.label, styles.flex]}>{t('settings.reminderOn')}</Text>
          <Switch
            trackColor={{ false: colors.border, true: colors.text }}
            thumbColor={settings.reminderOn ? colors.background : colors.muted}
            value={settings.reminderOn}
            onValueChange={(v) => void onToggleReminder(v)}
          />
        </View>
        <Text style={styles.help}>{t('settings.reminderHelp')}</Text>
        {denied && <Text style={styles.error}>{t('settings.reminderDenied')}</Text>}
        {settings.reminderOn && (
          <View style={styles.time}>
            <Pressable
              style={styles.step}
              onPress={() => shiftReminder(-REMINDER_STEP_MINUTES)}
              accessibilityLabel={t('settings.earlier')}
            >
              <Text style={styles.stepText}>−</Text>
            </Pressable>
            <Text style={styles.timeText}>
              {pad(settings.reminderHour)}:{pad(settings.reminderMinute)}
            </Text>
            <Pressable
              style={styles.step}
              onPress={() => shiftReminder(REMINDER_STEP_MINUTES)}
              accessibilityLabel={t('settings.later')}
            >
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
        )}
      </View>

      <Text style={styles.heading}>{caps(t('settings.sources'))}</Text>
      <View style={styles.card}>
        <Text style={styles.help} selectable>
          {t('settings.sourcesLevels')}
        </Text>
      </View>

      {settleTimes && (
        // Test builds only: what the reader measured on this phone.
        <>
          <Text style={styles.heading}>{caps(t('settings.diagnostics'))}</Text>
          <Pressable style={styles.card} onPress={resetSettleTimes}>
            <Text style={styles.label}>{t('settings.settleTitle')}</Text>
            <Text style={styles.help}>
              {t('settings.settleValues', {
                rotation: settleTimes.rotation,
                size: settleTimes.size,
                wait: maxSettleWait(settleTimes),
              })}
            </Text>
          </Pressable>
          <View style={styles.card}>
            <Text style={styles.label}>{t('settings.smoothTitle')}</Text>
            <Text style={styles.help} selectable>
              {smoothness
                ? t('settings.smoothValues', {
                    frames: smoothness.scroll.frames,
                    slow: smoothness.scroll.slow,
                    share: slowShare(smoothness.scroll),
                    worst: smoothness.scroll.worst,
                    draw: smoothness.drawWorst,
                    turns: smoothness.turns,
                    turnFrames: smoothness.turn.frames,
                    turnSlow: smoothness.turn.slow,
                    turnShare: slowShare(smoothness.turn),
                    turnGap: smoothness.turn.worst,
                    turnWorst: smoothness.turnWorst,
                  })
                : t('settings.smoothNone')}
            </Text>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
    heading: {
      marginTop: spacing.lg,
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.text,
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1.2,
      color: colors.muted,
    },
    card: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    row: { flexDirection: 'row', alignItems: 'center' },
    flex: { flex: 1 },
    label: { fontSize: 16, color: colors.text },
    help: { marginTop: spacing.xs, fontSize: 13, lineHeight: 19, color: colors.muted },
    error: { marginTop: spacing.sm, fontSize: 13, lineHeight: 19, color: colors.danger },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
    option: {
      minWidth: 52,
      alignItems: 'center',
      paddingVertical: 7,
      paddingHorizontal: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
    },
    optionActive: { backgroundColor: colors.text, borderColor: colors.text },
    optionText: { fontSize: 15, color: colors.text },
    optionTextActive: { color: colors.background, fontWeight: '600' },
    time: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.lg,
      marginTop: spacing.md,
    },
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepText: { fontSize: 22, color: colors.text },
    timeText: {
      fontFamily: readingFont,
      fontSize: 28,
      color: colors.text,
      minWidth: 90,
      textAlign: 'center',
    },
  });
