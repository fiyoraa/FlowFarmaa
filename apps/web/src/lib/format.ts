/**
 * Date and time formatting shared by the patient, pharmacist and admin screens.
 *
 * Rules from docs/design-system.md section 10: dates in records read
 * "7 Dec 2026", dates in charts read "Dec 4", clock times read "18:46", and a
 * window reads "09:00 to 10:00". One locale and one spelling everywhere, so a
 * time that appears on the pickup screen, the confirmation and the counter desk
 * never disagrees.
 */

const LOCALE = 'en-GB';

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const dayFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
});

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "7 Dec 2026" */
export function formatRecordDate(value: string | Date): string {
  return dateFormatter.format(new Date(value));
}

/** "Monday 8 Dec". Used to group pickup slots by the day they fall on. */
export function formatDayHeading(value: string | Date): string {
  return dayFormatter.format(new Date(value));
}

/** "18:46" */
export function formatClock(value: string | Date): string {
  return timeFormatter.format(new Date(value));
}

/** "09:00 to 10:00" */
export function formatWindow(start: string | Date, end: string | Date): string {
  return `${formatClock(start)} to ${formatClock(end)}`;
}

/** "Mon 8 Dec, 09:00 to 10:00" for a single line inside a record. */
export function formatSlotLine(start: string | Date, end: string | Date): string {
  const day = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day.format(new Date(start))}, ${formatWindow(start, end)}`;
}

/** Local calendar day key, "2026-12-08", for grouping without timezone drift. */
export function dayKey(value: string | Date): string {
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
