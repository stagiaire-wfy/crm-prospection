export function nextOccurrence(date: string, frequency: string) {
  const [y, m, d] = date.split("-").map(Number);
  const offset =
    frequency === "monthly" ? 1 : frequency === "quarterly" ? 3 : 12;
  const next = new Date(Date.UTC(y, m - 1 + offset, 1));
  const last = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate();
  next.setUTCDate(Math.min(d, last));
  return next.toISOString().slice(0, 10);
}
