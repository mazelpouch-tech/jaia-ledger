"use client";

import { useMemo } from "react";
import { getMonthKey, getTodayISO } from "@/lib/format";
import type { Period, PeriodMode } from "@/lib/period";

const MONTHS_BACK = 36; // how far back the month list goes

const MODES: { value: PeriodMode; label: string }[] = [
  { value: "day", label: "Jour" },
  { value: "month", label: "Mois" },
  { value: "6m", label: "6 mois" },
  { value: "12m", label: "1 an" },
  { value: "custom", label: "Période" },
];

function buildMonthOptions(): { label: string; value: string }[] {
  const options: { label: string; value: string }[] = [];
  const now = new Date();
  for (let i = 0; i <= MONTHS_BACK; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    options.push({ label: label.charAt(0).toUpperCase() + label.slice(1), value: getMonthKey(d) });
  }
  return options;
}

const inputCls =
  "rounded-lg border border-cream-dark bg-white px-3 py-2 text-sm text-brown-dark outline-none focus:border-gold focus:ring-1 focus:ring-gold";

export default function PeriodSelector({
  value,
  onChange,
  className = "",
}: {
  value: Period;
  onChange: (p: Period) => void;
  className?: string;
}) {
  const monthOptions = useMemo(() => buildMonthOptions(), []);
  const today = getTodayISO();

  const set = (patch: Partial<Period>) => onChange({ ...value, ...patch });

  return (
    <div className={`flex flex-col gap-2 sm:items-end ${className}`}>
      {/* Mode tabs */}
      <div className="inline-flex flex-wrap rounded-lg border border-cream-dark bg-white p-0.5">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => set({ mode: m.value })}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              value.mode === m.value ? "bg-gold text-white" : "text-brown hover:bg-cream-dark"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Mode-specific input */}
      {value.mode === "month" && (
        <select value={value.month} onChange={(e) => set({ month: e.target.value })} className={inputCls}>
          {monthOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}

      {value.mode === "day" && (
        <input
          type="date"
          value={value.day}
          max={today}
          onChange={(e) => e.target.value && set({ day: e.target.value })}
          className={inputCls}
        />
      )}

      {value.mode === "custom" && (
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={value.from}
            max={today}
            onChange={(e) => e.target.value && set({ from: e.target.value })}
            className={inputCls}
            aria-label="Date de début"
          />
          <span className="text-xs text-brown">&rarr;</span>
          <input
            type="date"
            value={value.to}
            max={today}
            onChange={(e) => e.target.value && set({ to: e.target.value })}
            className={inputCls}
            aria-label="Date de fin"
          />
        </div>
      )}
    </div>
  );
}
