/* Calendar dates ("2026-12-30") are days, not instants: read and compare them in local time. */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Today as YYYY-MM-DD in the user's own time zone (not UTC). */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A Date for either a YYYY-MM-DD day (local midnight) or a full timestamp. Null when invalid. */
export function toLocalDate(value?: string | null): Date | null {
  if (!value) return null;
  const m = value.match(DATE_ONLY);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
