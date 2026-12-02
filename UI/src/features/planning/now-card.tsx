"use client";
import { Play, Timer, X } from "lucide-react";
import { entryFacts, entryPhase, entryTiming } from "./day-plan";
import type { Entry } from "./day-actions";
import { shortTime } from "./agenda-blocks";

/** Yüklenmiş plan öğesinin mevcut başlatma eylemlerini öne çıkarır; yeni veri okumaz. */
export function NowCard({
  entry,
  now,
  zone,
  format,
  canStart,
  start,
  five,
  onClose,
}: {
  entry: Entry;
  now: number;
  zone: string;
  format: string;
  canStart: boolean;
  start: () => void;
  five?: (trigger: HTMLElement) => void;
  onClose?: () => void;
}) {
  const facts = entryFacts(entry);
  const timing = entryTiming(entry);
  const project = entry.kind === "block" ? entry.block.taskSnapshot?.task.project?.name : null;
  const metadata = [project ?? facts.parent, facts.estimate].filter(Boolean).join(" · ");
  return (
    <section className="day-now-card" aria-labelledby="day-now-title">
      <div className="day-now-copy">
        <p className="day-now-when">
          {entryPhase(entry, now) === "current" ? "Şimdi" : "Sıradaki"}
          {timing.startsAt && (
            <>
              {" "}
              · {shortTime(timing.startsAt, zone, format)}
              {timing.endsAt && `–${shortTime(timing.endsAt, zone, format)}`}
            </>
          )}
        </p>
        <h2 id="day-now-title">{facts.title}</h2>
        {metadata && <p className="day-now-meta">{metadata}</p>}
      </div>
      <div className="day-now-actions">
        {five && (
          <button type="button" disabled={!canStart} onClick={event => five(event.currentTarget)}>
            <Timer size={15} aria-hidden="true" />5 dk ile başla
          </button>
        )}
        <button type="button" className="primary" disabled={!canStart} onClick={start}>
          <Play size={15} aria-hidden="true" />
          Başlat
        </button>
      </div>
      {onClose && (
        <button type="button" className="ghost icon day-now-close" aria-label="Şimdi kartını gizle" onClick={onClose}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
