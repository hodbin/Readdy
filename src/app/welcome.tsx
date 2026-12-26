import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { GOALS, INTERESTS, NO_PROFILE, type Profile } from '@/content/profile';
import { NO_FILTER } from '@/content/shelf';
import { LEVELS } from '@/content/types';
import { getProfile, keepProfile } from '@/db/profileStore';
import { getShelfFilter, keepShelfFilter } from '@/db/shelfStore';
import { caps } from '@/i18n/caps';

/**
 * Three questions, asked when the app is first opened and reachable from
 * the settings afterwards: level, what the user likes to read about, and
 * why they read. Every one may be left open. The answers stay on the phone.
 */
export default function WelcomeScreen() {
  const { styles } = useThemed(makeStyles);
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [first] = useState(() => getProfile() === null);
  const [profile, setProfile] = useState<Profile>(() => getProfile() ?? NO_PROFILE);

  const finish = (answers: Profile) => {
    keepProfile(answers);
    // The list of texts opens at the user's level; the filter can be changed there.
    if (answers.level) keepShelfFilter({ ...getShelfFilter(), level: answers.level });
    else if (first) keepShelfFilter(NO_FILTER);
    if (!first && router.canGoBack()) router.back();
    else router.replace('/');
  };

  const toggleInterest = (interest: Profile['interests'][number]) =>
    setProfile((now) => ({
      ...now,
      interests: now.interests.includes(interest)
        ? now.interests.filter((other) => other !== interest)
        : INTERESTS.filter((other) => other === interest || now.interests.includes(other)),
    }));

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        {
          paddingBottom: spacing.xl + insets.bottom,
          paddingLeft: spacing.lg + insets.left,
          paddingRight: spacing.lg + insets.right,
        },
      ]}
    >
      {first && <Text style={styles.intro}>{t('welcome.intro')}</Text>}

      <Text style={styles.heading}>{caps(t('welcome.level'))}</Text>
      {LEVELS.map((level) => {
        const on = profile.level === level;
        return (
          <Pressable
            key={level}
            style={styles.row}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => setProfile((now) => ({ ...now, level: on ? null : level }))}
          >
            <Text style={[styles.mark, on && styles.markOn]}>{level}</Text>
            <Text style={[styles.rowText, on && styles.rowTextOn]}>
              {t(`welcome.levels.${level}`)}
            </Text>
          </Pressable>
        );
      })}
      <Text style={styles.help}>{t('welcome.levelHelp')}</Text>

      <Text style={styles.heading}>{caps(t('welcome.interests'))}</Text>
      <View style={styles.options}>
        {INTERESTS.map((interest) => {
          const on = profile.interests.includes(interest);
          return (
            <Pressable
              key={interest}
              style={[styles.option, on && styles.optionOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggleInterest(interest)}
            >
              <Text style={[styles.optionText, on && styles.optionTextOn]}>
                {interest === 'story' ? t('texts.genre.story') : t(`texts.topic.${interest}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.heading}>{caps(t('welcome.goal'))}</Text>
      <View style={styles.options}>
        {GOALS.map((goal) => {
          const on = profile.goal === goal;
          return (
            <Pressable
              key={goal}
              style={[styles.option, on && styles.optionOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setProfile((now) => ({ ...now, goal: on ? null : goal }))}
            >
              <Text style={[styles.optionText, on && styles.optionTextOn]}>
                {t(`welcome.goals.${goal}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable style={styles.done} accessibilityRole="button" onPress={() => finish(profile)}>
        <Text style={styles.doneText}>{t(first ? 'welcome.start' : 'welcome.save')}</Text>
      </Pressable>
      {first && (
        <Pressable
          style={styles.skip}
          hitSlop={8}
          accessibilityRole="button"
          onPress={() => finish(NO_PROFILE)}
        >
          <Text style={styles.skipText}>{t('welcome.skip')}</Text>
        </Pressable>
      )}
      <Text style={styles.note}>{t('welcome.private')}</Text>
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    content: { paddingTop: spacing.md },
    intro: {
      fontFamily: readingFont,
      fontSize: 18,
      lineHeight: 27,
      color: colors.text,
      marginBottom: spacing.sm,
    },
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
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    mark: {
      width: 44,
      fontFamily: readingFont,
      fontSize: 17,
      color: colors.muted,
    },
    markOn: { color: colors.text, fontWeight: '700' },
    rowText: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.muted },
    rowTextOn: { color: colors.text, fontWeight: '600' },
    help: { marginTop: spacing.sm, fontSize: 13, lineHeight: 19, color: colors.muted },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
    option: {
      paddingVertical: 8,
      paddingHorizontal: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
    },
    optionOn: { backgroundColor: colors.text, borderColor: colors.text },
    optionText: { fontSize: 15, color: colors.text },
    optionTextOn: { color: colors.background, fontWeight: '600' },
    done: {
      marginTop: spacing.xl,
      alignItems: 'center',
      paddingVertical: 12,
      borderRadius: radius.md,
      backgroundColor: colors.text,
    },
    doneText: { fontSize: 16, fontWeight: '600', color: colors.background },
    skip: { marginTop: spacing.md, alignItems: 'center' },
    skipText: { fontSize: 15, color: colors.muted, textDecorationLine: 'underline' },
    note: {
      marginTop: spacing.lg,
      fontSize: 13,
      lineHeight: 19,
      color: colors.muted,
      textAlign: 'center',
    },
  });
