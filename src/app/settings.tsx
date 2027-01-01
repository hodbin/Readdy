import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { SectionLabel } from '@/components/SectionLabel';
import { TextLink } from '@/components/TextLink';
import { Chip } from '@/components/Chip';
import {
  THEME_PREFERENCES,
  useTheme,
  spacing,
  useThemed,
  type Palette,
  readingFont,
} from '@/components/theme';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EXPLANATION_LANGUAGE, SHOW_DRAFTS } from '@/content';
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
import { OPEN_SETTING, parseOpenTimes, type OpenTimes } from '@/reader/openTimes';
import { parseSmoothness, slowShare, SMOOTH_SETTING, type Smoothness } from '@/reader/smooth';
import {
  loadReviewSettings,
  NEW_PER_DAY_OPTIONS,
  PRACTICE_SIZE_OPTIONS,
  saveReviewSettings,
  type ReviewSettings,
} from '@/db/reviewSettings';
import {
  EXPLANATION_LANGUAGES,
  LANGUAGE_NAMES,
  type ExplanationLanguage,
} from '@/content/languages';
import { keepExplanationLanguage } from '@/db/explanationStore';
import { getInterfaceChoice, type InterfaceChoice } from '@/db/languageStore';
import { restartApp } from '@/device/restart';
import { requestReminderPermission, syncReminders } from '@/device/reminders';
import i18n, { setInterfaceLanguage } from '@/i18n';

const REMINDER_STEP_MINUTES = 30;

const INTERFACE_CHOICES: InterfaceChoice[] = ['native', 'en'];

export default function SettingsScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { preference, setPreference } = useTheme();
  const { t } = useTranslation();
  const [interfaceChoice, setInterfaceChoice] = useState(getInterfaceChoice);
  const [explanation, setExplanation] = useState<ExplanationLanguage>(EXPLANATION_LANGUAGE);
  const [restartNote, setRestartNote] = useState(false);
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
  const [openTimes, setOpenTimes] = useState<OpenTimes | null>(null);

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
      getSetting(db, OPEN_SETTING)
        .then((stored) => setOpenTimes(parseOpenTimes(stored)))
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

  // The texts and the word store are put together for one language when the
  // app starts, so the choice is kept and the app started again.
  const onExplanation = async (language: ExplanationLanguage) => {
    if (language === explanation) return;
    setExplanation(language);
    keepExplanationLanguage(language);
    if (!(await restartApp())) setRestartNote(true);
  };

  const onInterface = async (choice: InterfaceChoice) => {
    setInterfaceChoice(choice);
    await setInterfaceLanguage(choice);
    // The reminders planned ahead carry their words: plan them anew.
    await syncReminders(db, {
      title: i18n.t('reminder.title'),
      body: i18n.t('reminder.body'),
      channelName: i18n.t('reminder.channel'),
    });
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
        <Chip
          key={value}
          label={String(value)}
          selected={value === current}
          onPress={() => onPick(value)}
        />
      ))}
    </View>
  );

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SectionLabel rule>{t('settings.reading')}</SectionLabel>
      <Pressable
        style={styles.card}
        accessibilityRole="button"
        onPress={() => router.push('/welcome')}
      >
        <View style={styles.row}>
          <Text style={[styles.label, styles.flex]}>{t('settings.profile')}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </View>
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
      <View style={styles.card}>
        <Text style={styles.label}>{t('settings.readingHistory')}</Text>
        <Text style={styles.help}>
          {t(historyCleared ? 'settings.clearHistoryDone' : 'settings.clearHistoryHelp')}
        </Text>
        <Button
          compact
          kind="dangerQuiet"
          label={t('settings.clearHistory')}
          style={styles.inCard}
          onPress={() => {
            setHistoryCleared(false);
            setAskClear(true);
          }}
        />
      </View>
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

      <SectionLabel rule>{t('settings.review')}</SectionLabel>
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
      <Pressable
        style={[styles.card, styles.row]}
        accessibilityRole="switch"
        accessibilityState={{ checked: settings.haptics }}
        onPress={() => void change({ haptics: !settings.haptics })}
      >
        <Text style={[styles.label, styles.flex]}>{t('settings.haptics')}</Text>
        <Switch
          trackColor={{ false: colors.border, true: colors.text }}
          thumbColor={settings.haptics ? colors.background : colors.muted}
          value={settings.haptics}
          onValueChange={(v) => void change({ haptics: v })}
        />
      </Pressable>
      <Pressable
        style={[styles.card, styles.row]}
        accessibilityRole="switch"
        accessibilityState={{ checked: settings.listening }}
        onPress={() => void change({ listening: !settings.listening })}
      >
        <Text style={[styles.label, styles.flex]}>{t('settings.listening')}</Text>
        <Switch
          trackColor={{ false: colors.border, true: colors.text }}
          thumbColor={settings.listening ? colors.background : colors.muted}
          value={settings.listening}
          onValueChange={(v) => void change({ listening: v })}
        />
      </Pressable>

      <SectionLabel rule>{t('settings.appearance')}</SectionLabel>
      <View style={styles.card}>
        <Text style={styles.label}>{t('settings.theme')}</Text>
        <View style={styles.options}>
          {THEME_PREFERENCES.map((value) => (
            <Chip
              key={value}
              label={t(`settings.themes.${value}`)}
              selected={value === preference}
              onPress={() => setPreference(value)}
            />
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{t('settings.interfaceLanguage')}</Text>
        <View style={styles.options}>
          {INTERFACE_CHOICES.map((value) => (
            <Chip
              key={value}
              label={t(`settings.interface.${value}`)}
              selected={value === interfaceChoice}
              onPress={() => onInterface(value)}
            />
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{t('settings.explanationLanguage')}</Text>
        <Text style={styles.help}>{t('settings.explanationHint')}</Text>
        <View style={styles.options}>
          {EXPLANATION_LANGUAGES.map((value) => (
            <Chip
              key={value}
              label={LANGUAGE_NAMES[value]}
              selected={value === explanation}
              onPress={() => void onExplanation(value)}
            />
          ))}
        </View>
        {restartNote && <Text style={styles.help}>{t('settings.explanationRestart')}</Text>}
      </View>

      <SectionLabel rule>{t('settings.reminder')}</SectionLabel>
      <View style={styles.card}>
        <Pressable
          style={styles.row}
          accessibilityRole="switch"
          accessibilityState={{ checked: settings.reminderOn }}
          onPress={() => void onToggleReminder(!settings.reminderOn)}
        >
          <Text style={[styles.label, styles.flex]}>{t('settings.reminderOn')}</Text>
          <Switch
            trackColor={{ false: colors.border, true: colors.text }}
            thumbColor={settings.reminderOn ? colors.background : colors.muted}
            value={settings.reminderOn}
            onValueChange={(v) => void onToggleReminder(v)}
          />
        </Pressable>
        <Text style={styles.help}>{t('settings.reminderHelp')}</Text>
        {denied && (
          <>
            <Text style={styles.error}>{t('settings.reminderDenied')}</Text>
            <TextLink
              label={t('settings.openNotificationSettings')}
              onPress={() => void Linking.openSettings().catch(() => {})}
            />
          </>
        )}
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

      <SectionLabel rule>{t('settings.sources')}</SectionLabel>
      <View style={styles.card}>
        <Text style={styles.help} selectable>
          {t('settings.sourcesLevels')}
        </Text>
      </View>

      {settleTimes && (
        // Test builds only: what the reader measured on this phone.
        <>
          <SectionLabel rule>{t('settings.diagnostics')}</SectionLabel>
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
          <View style={styles.card}>
            <Text style={styles.label}>{t('settings.openTitle')}</Text>
            <Text style={styles.help} selectable>
              {openTimes ? t('settings.openValues', { ...openTimes }) : t('settings.openNone')}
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
    card: {
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    row: { flexDirection: 'row', alignItems: 'center' },
    flex: { flex: 1 },
    inCard: { alignSelf: 'flex-start', marginTop: spacing.sm },
    label: { fontSize: 16, color: colors.text },
    help: { marginTop: spacing.xs, fontSize: 13, lineHeight: 19, color: colors.muted },
    error: { marginTop: spacing.sm, fontSize: 13, lineHeight: 19, color: colors.danger },
    options: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: spacing.sm,
      marginTop: spacing.xs,
    },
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
