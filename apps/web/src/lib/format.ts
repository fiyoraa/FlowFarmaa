/**
 * Date and time formatting shared by the patient, pharmacist and admin screens.
 *
 * Rules from docs/design-system.md section 10: dates in records read
 * "7 Dec 2026", dates in charts read "Dec 4", clock times read "18:46", and a
 * window reads "09:00 to 10:00". One locale and one spelling everywhere, so a
 * time that appears on the pickup screen, the confirmation and the counter desk
 * never disagrees.
 *
 * Time zone. A hospital runs on one clock. A pickup window is a wall-clock fact
 * at the counter ("09:00 to 10:00"), not an instant that shifts with the
 * viewer's laptop, so every calendar fact is formatted in the depot's own zone.
 * The seed and the API store the instant in UTC, for example a 09:00 WIB window
 * as `02:00Z` and a `slotDate` as UTC midnight, and label them WIB in the data.
 * This module renders those instants back in Asia/Jakarta. Formatting in the
 * browser's own zone instead would show a 09:00 window as 02:00 in London and
 * 16:00 in Tokyo, and would let a test pass in one zone and fail in another.
 */

const LOCALE = 'en-GB';

/**
 * The hospital's operating zone for every calendar fact: depot pickup times,
 * record dates, and appointment days. It matches the `WIB` the seed data names,
 * so the screens and the stored instants agree on every machine.
 */
export const OPERATING_TIME_ZONE = 'Asia/Jakarta';

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: OPERATING_TIME_ZONE,
});

const dayFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  timeZone: OPERATING_TIME_ZONE,
});

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: OPERATING_TIME_ZONE,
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
  const day = new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: OPERATING_TIME_ZONE,
  });
  return `${day.format(new Date(start))}, ${formatWindow(start, end)}`;
}

/**
 * Calendar day key, "2026-12-08", for grouping without timezone drift.
 *
 * Read from the day in the operating zone, never from the machine's local
 * getters, so two slots at 09:00 and 10:00 in the same clinic day land in the
 * same group on every machine.
 */
export function dayKey(value: string | Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: OPERATING_TIME_ZONE,
  }).format(new Date(value));
}
