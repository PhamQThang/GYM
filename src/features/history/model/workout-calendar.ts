import type { WorkoutHistoryEntry } from './workout-history';

export function shiftWorkoutMonth(monthKey: string, months: number): string {
  const month = new Date(monthKey + '-01T00:00:00Z');
  month.setUTCMonth(month.getUTCMonth() + months);
  return month.toISOString().slice(0, 7);
}

export function getWorkoutCalendarMonth(
  monthKey: string,
  entries: readonly WorkoutHistoryEntry[]
) {
  const firstDay = new Date(monthKey + '-01T00:00:00Z');
  const lastDay = new Date(firstDay);
  lastDay.setUTCMonth(firstDay.getUTCMonth() + 1, 0);
  const leadingDays = (firstDay.getUTCDay() + 6) % 7;
  const entriesByDay = new Map<string, WorkoutHistoryEntry[]>();
  let totalSessions = 0;

  for (const entry of entries) {
    if (!entry.dateKey.startsWith(monthKey + '-')) continue;
    const dayEntries = entriesByDay.get(entry.dateKey);
    if (dayEntries) dayEntries.push(entry);
    else entriesByDay.set(entry.dateKey, [entry]);
    totalSessions++;
  }

  const days = Array.from({ length: lastDay.getUTCDate() }, (_, index) => {
    const dateKey = monthKey + '-' + String(index + 1).padStart(2, '0');
    const dayEntries = entriesByDay.get(dateKey) ?? [];
    return {
      dateKey,
      entries: dayEntries,
      hasUnfinishedWorkout: dayEntries.some(
        ({ session }) => session.status !== 'COMPLETED'
      )
    };
  });

  return { days, leadingDays, totalSessions };
}
