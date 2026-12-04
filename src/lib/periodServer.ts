import { sql, type SQL, type AnyColumn } from "drizzle-orm";
import { isISODate, isMonthKey, monthToRange, type DateRange } from "@/lib/period";

/**
 * Read the requested date range from query params.
 * Accepts `from` + `to` (YYYY-MM-DD, inclusive) or the legacy `month` (YYYY-MM).
 * Returns null when no (valid) period was requested.
 */
export function rangeFromParams(searchParams: URLSearchParams): DateRange | null {
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (isISODate(from) || isISODate(to)) {
    const f = isISODate(from) ? from : (to as string);
    const t = isISODate(to) ? to : (from as string);
    return f <= t ? { from: f, to: t } : { from: t, to: f };
  }
  const month = searchParams.get("month");
  if (isMonthKey(month)) return monthToRange(month);
  return null;
}

/** Same as rangeFromParams but defaults to the current month. */
export function rangeFromParamsOrCurrentMonth(searchParams: URLSearchParams): DateRange {
  return rangeFromParams(searchParams) ?? monthToRange(new Date().toISOString().slice(0, 7));
}

/** SQL condition: column between range.from and range.to (inclusive). */
export function inRange(column: AnyColumn, range: DateRange): SQL {
  return sql`${column} >= ${range.from} and ${column} <= ${range.to}`;
}
