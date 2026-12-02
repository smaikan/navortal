"use client";
import { useId } from "react";
import { estimateText } from "../tasks/model";
import { energies } from "../support/model";
import { pickerRows, useTaskPicker, type PickerRow } from "../tasks/picker";
import type { DayActions } from "./day-actions";
import "./suggestions.css";

/** Öneri satırında öncelik, tahmini süre ve efor bilgisini tek kısa satırda toplar. */
export function suggestionMeta(row: PickerRow, isToday: boolean): { text: string; urgent: boolean } {
  const urgent = row.priority === "Urgent" || row.priority === "High";
  const reason =
    row.priority === "Urgent"
      ? "Acil öncelik"
      : row.priority === "High"
        ? "Yüksek öncelik"
        : isToday
          ? "Bugüne atanmış"
          : "Bu güne atanmış";
  const estimate = estimateText(row.directEstimatedSeconds);
  const energy = row.energyDemand ? `Efor: ${energies[row.energyDemand]}` : "";
  return {
    text: [reason, estimate, energy].filter(Boolean).join(" · "),
    urgent,
  };
}

/** Gün planı dışındaki öneri kartı: geniş ekranda sağ sütunda, dar ekranda listenin altında durur. */
export function SuggestionsCard({
  date,
  planned,
  actions,
  isToday = true,
  title = isToday ? "Bugün için öneriler" : "Bu güne atanmış görevler",
  description = isToday ? "Tarih aralığı bugün biten veya bekleyen işler." : "Tarih aralığı bu günü kapsayan işler.",
}: {
  date: string;
  planned: ReadonlySet<string>;
  actions: DayActions;
  isToday?: boolean;
  title?: string;
  description?: string;
}) {
  const titleId = useId();
  const query = useTaskPicker(date, "");
  const assigned = pickerRows(query.data?.pages, "assigned", planned);
  const last = query.data?.pages.at(-1)?.assigned;
  const moreAssigned = !!last && Number(last.offset) + last.items.length < Number(last.total);
  if (!assigned.length) return null;
  const busy = !!actions.pending || actions.uncertainCreate;
  return (
    <section className="day-suggestions" aria-labelledby={titleId}>
      <header className="day-suggestions-head">
        <h2 id={titleId}>{title}</h2>
        <p className="day-suggestions-lead">{description}</p>
      </header>
      <ul className="day-suggestions-list">
        {assigned.map(row => {
          const meta = suggestionMeta(row, isToday);
          return (
            <li key={row.id} className="day-suggestions-row">
              <div className="day-suggestions-copy">
                <span className="day-suggestions-title">
                  {row.parentTitle && <span className="day-suggestions-parent">{row.parentTitle} › </span>}
                  {row.title}
                </span>
                <span className={meta.urgent ? "day-suggestions-meta urgent" : "day-suggestions-meta"}>
                  {meta.text}
                </span>
              </div>
              <button
                type="button"
                className="secondary day-suggestions-add"
                disabled={busy}
                aria-label={`Plana ekle: ${row.title}`}
                onClick={() => void actions.add(row.id)}
              >
                Ekle
              </button>
            </li>
          );
        })}
      </ul>
      {moreAssigned && (
        <button
          type="button"
          className="day-suggestions-more"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Diğer görevleri göster
        </button>
      )}
    </section>
  );
}
