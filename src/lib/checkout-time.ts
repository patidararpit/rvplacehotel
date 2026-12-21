const IST_OFFSET = 330 * 60_000;

export function checkoutInputs(now = new Date()) {
  const wall = new Date(now.getTime() + IST_OFFSET).toISOString();
  return { date: wall.slice(0, 10), time: wall.slice(11, 19) };
}

/** Interpret staff input in hotel IST, independently of the browser's timezone. */
export function checkoutInputToIso(date: string, time: string): string | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}(?::\d{2})?$/.test(time)
  )
    return null;
  const value = `${date}T${time.length === 5 ? time + ":00" : time}+05:30`;
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return null;
  const wall = checkoutInputs(instant);
  return wall.date === date &&
    wall.time === (time.length === 5 ? time + ":00" : time)
    ? instant.toISOString()
    : null;
}

export function validCheckoutIso(value: string): boolean {
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/,
  );
  if (!match || !Number.isFinite(new Date(value).getTime())) return false;
  const calendar = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return (
    calendar.getUTCFullYear() === Number(match[1]) &&
    calendar.getUTCMonth() === Number(match[2]) - 1 &&
    calendar.getUTCDate() === Number(match[3]) &&
    Number(match[4]) <= 23 &&
    Number(match[5]) <= 59 &&
    Number(match[6] || 0) <= 59
  );
}
