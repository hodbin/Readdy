import * as Haptics from 'expo-haptics';

/** A short vibration that tells right from wrong without looking. Never throws. */
export function answerFeedback(correct: boolean): void {
  Haptics.notificationAsync(
    correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
  ).catch(() => {});
}
