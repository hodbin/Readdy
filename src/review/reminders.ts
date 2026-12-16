/**
 * When the next reminders should fire: one a day at the chosen time, starting
 * today if that time has not passed and today's cards are not done yet.
 * They are re-planned every time the app is opened, so a fixed number of days
 * is enough; someone who stays away longer is not nagged for ever.
 */
export function reminderTimes(
  now: number,
  hour: number,
  minute: number,
  doneToday: boolean,
  days: number = 14,
): number[] {
  const times: number[] = [];
  const date = new Date(now);
  date.setHours(hour, minute, 0, 0);
  if (date.getTime() <= now || doneToday) date.setDate(date.getDate() + 1);
  for (let i = 0; i < days; i++) {
    times.push(date.getTime());
    date.setDate(date.getDate() + 1);
  }
  return times;
}
