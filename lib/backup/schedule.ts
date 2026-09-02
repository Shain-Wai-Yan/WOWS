/** Backup timing and retention use the operational calendar, not UTC. */
export const BACKUP_TIME_ZONE = 'Asia/Yangon';

type BackupCalendarDate = {
  year: number;
  month: number;
  day: number;
  weekday: string;
};

function backupCalendarDate(now: Date): BackupCalendarDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BACKUP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes): string => parts.find((part) => part.type === type)?.value ?? '';
  return {
    year: Number(value('year')),
    month: Number(value('month')),
    day: Number(value('day')),
    weekday: value('weekday'),
  };
}

function calendarIsoDate(date: BackupCalendarDate): string {
  return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

/** The backup job runs at midnight Myanmar time, so tiers use that same date. */
export function backupTiers(now: Date): Array<'daily' | 'weekly' | 'monthly'> {
  const date = backupCalendarDate(now);
  const result: Array<'daily' | 'weekly' | 'monthly'> = ['daily'];
  if (date.weekday === 'Sun') result.push('weekly');
  if (date.day === 1) result.push('monthly');
  return result;
}

export function backupFinalPrefix(tier: 'daily' | 'weekly' | 'monthly', now: Date): string {
  const date = backupCalendarDate(now);
  const day = calendarIsoDate(date);
  if (tier === 'daily') return `daily/${day}`;
  if (tier === 'monthly') return `monthly/${day.slice(0, 7)}`;

  // Represent the Myanmar calendar day at UTC midnight only for week arithmetic.
  const calendarDay = new Date(Date.UTC(date.year, date.month - 1, date.day));
  const yearStart = Date.UTC(date.year, 0, 1);
  const week = Math.ceil((((calendarDay.getTime() - yearStart) / 86_400_000) + new Date(yearStart).getUTCDay() + 1) / 7);
  return `weekly/${date.year}-W${String(week).padStart(2, '0')}`;
}
