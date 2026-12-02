"use client";
import { Temporal } from "temporal-polyfill";

type Change = Record<string, string | null>;

/** Bugünün bulunduğu pazartesi–pazar haftası. Günler yerel takvim günüdür, saat dilimi kayması yok. */
export function weekOf(today: string) {
  const day = Temporal.PlainDate.from(today);
  const start = day.subtract({ days: day.dayOfWeek - 1 });
  return { from: start.toString(), to: start.add({ days: 6 }).toString() };
}

/** Hızlı tarih süzgeçleri. Filtre panelindeki dateFrom/dateTo parametrelerini kullanır, yeni parametre eklemez. */
export function QuickFilters({
  params,
  today,
  setFilters,
}: {
  params: URLSearchParams;
  today: string;
  setFilters: (changes: Change) => void;
}) {
  const state = params.get("state");
  const from = params.get("dateFrom") ?? "";
  const to = params.get("dateTo") ?? "";
  const week = weekOf(today);
  const options = [
    { label: "Tümü", on: !state && !from && !to, change: { state: null, dateFrom: null, dateTo: null } },
    {
      label: "Bugün",
      on: !state && from === today && to === today,
      change: { state: null, dateFrom: today, dateTo: today },
    },
    {
      label: "Bu hafta",
      on: !state && from === week.from && to === week.to,
      change: { state: null, dateFrom: week.from, dateTo: week.to },
    },
  ];
  return (
    <div className="r2-quick" role="group" aria-label="Hızlı filtreler">
      {options.map(option => (
        <button key={option.label} type="button" aria-pressed={option.on} onClick={() => setFilters(option.change)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
