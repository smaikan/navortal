"use client";
import { useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { TaskPicker, PickerLabel, pickerRows, useTaskPicker } from "../tasks/picker";
import type { DayActions } from "./day-actions";
import "./styles.css";

/** Başlıktaki ve boş durumdaki eylemler aynı satır içi seçiciyi açar. */
export function focusPlanAdd() {
  const input = document.getElementById("plana-ekle");
  input?.scrollIntoView({ block: "center", behavior: "instant" });
  input?.focus({ preventScroll: true });
}

export function AddToPlan({
  date,
  planned,
  plannedTitles,
  actions,
  large = false,
  focusRequest = 0,
}: {
  date: string;
  planned: ReadonlySet<string>;
  plannedTitles: ReadonlySet<string>;
  actions: DayActions;
  large?: boolean;
  focusRequest?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusRequest > 0) focusPlanAdd();
  }, [focusRequest]);
  useEffect(() => {
    const focus = () => {
      if (window.location.hash !== "#plana-ekle") return;
      const input = root.current?.querySelector<HTMLInputElement>("#plana-ekle");
      input?.scrollIntoView({ block: "center" });
      input?.focus({ preventScroll: true });
    };
    const frame = requestAnimationFrame(focus);
    window.addEventListener("hashchange", focus);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", focus);
    };
  }, []);
  const failure = actions.failure?.id.startsWith("add:") ? actions.failure.text : "";
  return (
    <div ref={root} className={large ? "r2-add-plan-large" : undefined}>
      <TaskPicker
        inputId="plana-ekle"
        leadingIcon={<Plus size={18} aria-hidden="true" />}
        date={date}
        excluded={planned}
        excludedTitles={plannedTitles}
        hierarchical
        choose={(row, scope) => actions.add(row.id, scope)}
        create={(title, fields) => actions.create(title, fields)}
        disabled={!!actions.pending || actions.uncertainCreate}
      />
      {actions.uncertainCreate && (
        <button type="button" disabled={!!actions.pending} onClick={() => void actions.retryCreate()}>
          Aynı eklemeyi güvenle yeniden dene
        </button>
      )}
      {failure && (
        <p role="alert" className="field-error">
          {failure}
        </p>
      )}
    </div>
  );
}
export function AssignedList({
  date,
  planned,
  actions,
  title = "Bu güne atanmış görevler",
}: {
  date: string;
  planned: ReadonlySet<string>;
  actions: DayActions;
  title?: string;
}) {
  const query = useTaskPicker(date, "");
  const assigned = pickerRows(query.data?.pages, "assigned", planned);
  const last = query.data?.pages.at(-1)?.assigned;
  const moreAssigned = !!last && Number(last.offset) + last.items.length < Number(last.total);
  if (!assigned.length) return null;
  return (
    <section className="r2-assigned" aria-labelledby="r2-assigned-title">
      <h3 id="r2-assigned-title">{title}</h3>
      <ul>
        {assigned.map(row => (
          <li key={row.id}>
            <PickerLabel row={row} />
            <button
              type="button"
              className="r2-soft"
              disabled={!!actions.pending || actions.uncertainCreate}
              aria-label={`Plana ekle: ${row.title}`}
              onClick={() => void actions.add(row.id)}
            >
              + Plana ekle
            </button>
          </li>
        ))}
      </ul>
      {moreAssigned && (
        <button type="button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          Diğer görevleri göster
        </button>
      )}
    </section>
  );
}
