import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SectionLabel } from '@/components/SectionLabel';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { TextLink } from '@/components/TextLink';
import { radius, readingFont, spacing, useThemed, type Palette } from '@/components/theme';
import { GOALS, INTERESTS, NO_PROFILE, type Profile } from '@/content/profile';
import { NO_FILTER } from '@/content/shelf';
import { LEVELS } from '@/content/types';
import { getProfile, keepProfile } from '@/db/profileStore';
import { getShelfFilter, keepShelfFilter } from '@/db/shelfStore';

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

      <SectionLabel rule>{t('welcome.level')}</SectionLabel>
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
            <View style={[styles.mark, on && styles.markOn]}>
              <Text style={[styles.markText, on && styles.markTextOn]}>{level}</Text>
            </View>
            <Text style={[styles.rowText, on && styles.rowTextOn]}>
              {t(`welcome.levels.${level}`)}
            </Text>
          </Pressable>
        );
      })}
      <Text style={styles.help}>{t('welcome.levelHelp')}</Text>

      <SectionLabel rule>{t('welcome.interests')}</SectionLabel>
      <View style={styles.options}>
        {INTERESTS.map((interest) => {
          const on = profile.interests.includes(interest);
          return (
            <Chip
              key={interest}
              label={interest === 'story' ? t('texts.genre.story') : t(`texts.topic.${interest}`)}
              selected={on}
              onPress={() => toggleInterest(interest)}
            />
          );
        })}
      </View>

      <SectionLabel rule>{t('welcome.goal')}</SectionLabel>
      <View style={styles.options}>
        {GOALS.map((goal) => {
          const on = profile.goal === goal;
          return (
            <Chip
              key={goal}
              label={t(`welcome.goals.${goal}`)}
              selected={on}
              onPress={() => setProfile((now) => ({ ...now, goal: on ? null : goal }))}
            />
          );
        })}
      </View>

      <Button
        label={t(first ? 'welcome.start' : 'welcome.save')}
        style={styles.done}
        onPress={() => finish(profile)}
      />
      {first && (
        <TextLink
          label={t('welcome.skip')}
          tone="muted"
          style={styles.skip}
          onPress={() => finish(NO_PROFILE)}
        />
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
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 48,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    // The chosen level is filled with ink, like any chosen chip.
    mark: {
      width: 44,
      alignItems: 'center',
      paddingVertical: 4,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    markOn: { backgroundColor: colors.text, borderColor: colors.text },
    markText: { fontFamily: readingFont, fontSize: 16, color: colors.muted },
    markTextOn: { color: colors.background, fontWeight: '700' },
    rowTextOn: { color: colors.text },
    options: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: spacing.sm,
      marginTop: spacing.sm,
    },
    done: { marginTop: spacing.xl },
    skip: { alignItems: 'center', marginTop: spacing.xs },
    rowText: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.muted },
    help: { marginTop: spacing.sm, fontSize: 13, lineHeight: 19, color: colors.muted },
    note: {
      marginTop: spacing.lg,
      fontSize: 13,
      lineHeight: 19,
      color: colors.muted,
      textAlign: 'center',
    },
  });
