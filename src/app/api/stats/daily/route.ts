import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { encaissements, decaissements } from "@/db/schema";
import { sql } from "drizzle-orm";
import { rangeFromParamsOrCurrentMonth, inRange } from "@/lib/periodServer";
import { rangeDays } from "@/lib/period";

export async function GET(request: NextRequest) {
  try {
    if (!db) {
      return NextResponse.json([]);
    }

    const { searchParams } = new URL(request.url);
    // Accepts ?from=YYYY-MM-DD&to=YYYY-MM-DD or legacy ?month=YYYY-MM
    const range = rangeFromParamsOrCurrentMonth(searchParams);
    // Long periods (> ~2 months) are bucketed per month instead of per day
    const granularity: "day" | "month" = rangeDays(range) > 62 ? "month" : "day";
    // Inlined (not a bind param) so SELECT and GROUP BY expressions match exactly
    const fmt = sql.raw(granularity === "month" ? "'YYYY-MM'" : "'YYYY-MM-DD'");

    // Daily encaissements
    const dailyEnc = await db
      .select({
        day: sql<string>`to_char(${encaissements.date}, ${fmt})`,
        total: sql<string>`coalesce(sum(${encaissements.amount}), '0')`,
      })
      .from(encaissements)
      .where(inRange(encaissements.date, range))
      .groupBy(sql`to_char(${encaissements.date}, ${fmt})`)
      .orderBy(sql`to_char(${encaissements.date}, ${fmt})`);

    // Daily decaissements
    const dailyDec = await db
      .select({
        day: sql<string>`to_char(${decaissements.date}, ${fmt})`,
        total: sql<string>`coalesce(sum(${decaissements.amount}), '0')`,
      })
      .from(decaissements)
      .where(inRange(decaissements.date, range))
      .groupBy(sql`to_char(${decaissements.date}, ${fmt})`)
      .orderBy(sql`to_char(${decaissements.date}, ${fmt})`);

    // Payment method breakdown for encaissements
    const encByMethod = await db
      .select({
        method: encaissements.paymentMethod,
        total: sql<string>`coalesce(sum(${encaissements.amount}), '0')`,
      })
      .from(encaissements)
      .where(inRange(encaissements.date, range))
      .groupBy(encaissements.paymentMethod);

    // Payment method breakdown for decaissements
    const decByMethod = await db
      .select({
        method: decaissements.paymentMethod,
        total: sql<string>`coalesce(sum(${decaissements.amount}), '0')`,
      })
      .from(decaissements)
      .where(inRange(decaissements.date, range))
      .groupBy(decaissements.paymentMethod);

    // Build daily data with running balance
    const encMap = new Map(dailyEnc.map((r) => [r.day, parseFloat(r.total)]));
    const decMap = new Map(dailyDec.map((r) => [r.day, parseFloat(r.total)]));
    const allDays = new Set([...encMap.keys(), ...decMap.keys()]);

    let runningBalance = 0;
    const daily = Array.from(allDays)
      .sort()
      .map((day) => {
        const enc = encMap.get(day) || 0;
        const dec = decMap.get(day) || 0;
        runningBalance += enc - dec;
        return {
          day,
          dayLabel: granularity === "month" ? Number(day.slice(5, 7)) : Number(day.slice(8, 10)),
          label:
            granularity === "month"
              ? new Date(day + "-01T00:00:00").toLocaleDateString("fr-FR", { month: "short", year: "2-digit" })
              : new Date(day + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" }),
          enc,
          dec,
          runningBalance,
        };
      });

    return NextResponse.json({
      granularity,
      daily,
      encByMethod: encByMethod.map((r) => ({ method: r.method, total: parseFloat(r.total) })),
      decByMethod: decByMethod.map((r) => ({ method: r.method, total: parseFloat(r.total) })),
    });
  } catch (error) {
    console.error("GET /api/stats/daily error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
