// Shared period helpers (client + server safe — no DB imports).
// A "period" is what the user picks in the PeriodSelector; it always resolves
// to an inclusive date range { from, to } in YYYY-MM-DD form.

export type PeriodMode = "month" | "day" | "6m" | "12m" | "custom";

export interface Period {
  mode: PeriodMode;
  month: string; // YYYY-MM   (mode "month")
  day: string; // YYYY-MM-DD  (mode "day")
  from: string; // YYYY-MM-DD (mode "custom")
  to: string; // YYYY-MM-DD   (mode "custom")
}

export interface DateRange {
  from: string;
  to: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isISODate(s: string | null | undefined): s is string {
  return !!s && DATE_RE.test(s) && !isNaN(new Date(s + "T00:00:00").getTime());
}

export function isMonthKey(s: string | null | undefined): s is string {
  return !!s && MONTH_RE.test(s);
}

export function monthToRange(month: string): DateRange {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}

export function defaultPeriod(): Period {
  const now = new Date();
  const today = toISODate(now);
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  return { mode: "month", month, day: today, from: `${month}-01`, to: today };
}

/** Resolve a period to an inclusive date range. */
export function periodToRange(p: Period): DateRange {
  const now = new Date();
  switch (p.mode) {
    case "day":
      return { from: p.day, to: p.day };
    case "6m":
    case "12m": {
      const months = p.mode === "6m" ? 6 : 12;
      // Rolling window: from the 1st of the month (N-1) months ago through today
      const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
      return { from: toISODate(start), to: toISODate(now) };
    }
    case "custom": {
      const from = p.from <= p.to ? p.from : p.to;
      const to = p.from <= p.to ? p.to : p.from;
      return { from, to };
    }
    case "month":
    default:
      return monthToRange(p.month);
  }
}

/** Number of days in an inclusive range. */
export function rangeDays(r: DateRange): number {
  const a = new Date(r.from + "T00:00:00").getTime();
  const b = new Date(r.to + "T00:00:00").getTime();
  return Math.round((b - a) / 86400000) + 1;
}

/** The range of the same length immediately before `r`. */
export function previousRange(r: DateRange): DateRange {
  const days = rangeDays(r);
  const fromDate = new Date(r.from + "T00:00:00");
  // Whole calendar months compare to the previous whole month(s)
  const toDate = new Date(r.to + "T00:00:00");
  const isWholeMonths =
    fromDate.getDate() === 1 &&
    new Date(toDate.getFullYear(), toDate.getMonth() + 1, 0).getDate() === toDate.getDate();
  if (isWholeMonths) {
    const nMonths =
      (toDate.getFullYear() - fromDate.getFullYear()) * 12 + (toDate.getMonth() - fromDate.getMonth()) + 1;
    const pFrom = new Date(fromDate.getFullYear(), fromDate.getMonth() - nMonths, 1);
    const pTo = new Date(fromDate.getFullYear(), fromDate.getMonth(), 0);
    return { from: toISODate(pFrom), to: toISODate(pTo) };
  }
  const pTo = new Date(fromDate);
  pTo.setDate(pTo.getDate() - 1);
  const pFrom = new Date(pTo);
  pFrom.setDate(pFrom.getDate() - (days - 1));
  return { from: toISODate(pFrom), to: toISODate(pTo) };
}

/** Query-string params for an API call. */
export function rangeParams(r: DateRange): Record<string, string> {
  return { from: r.from, to: r.to };
}

function fmtDay(iso: string, withYear = true): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

/** Human label of a period, e.g. "Mars 2026", "12 mars 2026", "1 janv. → 4 déc. 2026". */
export function periodLabel(p: Period): string {
  const r = periodToRange(p);
  if (p.mode === "month") {
    const [y, m] = p.month.split("-").map(Number);
    const l = new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    return l.charAt(0).toUpperCase() + l.slice(1);
  }
  if (p.mode === "day") return fmtDay(r.from);
  const prefix = p.mode === "6m" ? "6 derniers mois · " : p.mode === "12m" ? "12 derniers mois · " : "";
  const sameYear = r.from.slice(0, 4) === r.to.slice(0, 4);
  return `${prefix}${fmtDay(r.from, !sameYear)} → ${fmtDay(r.to)}`;
}

/** Short label used in comparisons ("vs mois préc." / "vs période préc."). */
export function previousLabel(p: Period): string {
  if (p.mode === "month") return "vs mois préc.";
  if (p.mode === "day") return "vs veille";
  return "vs période préc.";
}

/** Filename-safe suffix for exports. */
export function periodFileSuffix(p: Period): string {
  const r = periodToRange(p);
  if (p.mode === "month") return p.month;
  if (r.from === r.to) return r.from;
  return `${r.from}_${r.to}`;
}
