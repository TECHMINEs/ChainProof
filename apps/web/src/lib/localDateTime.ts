/** The value a `datetime-local` input expects: this moment in the user's own time zone, to the minute. */
export function localDateTime(date = new Date()): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
