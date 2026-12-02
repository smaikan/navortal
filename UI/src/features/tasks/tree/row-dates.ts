import { Temporal } from "temporal-polyfill";

/** Satırdaki tarih rozetleri için yerel gün karşılaştırması. */
export function rowDates({
  from,
  to,
  deadlineAt,
  today,
  zone,
}: {
  from?: string | null;
  to?: string | null;
  deadlineAt: string | null;
  today: string;
  zone: string;
}) {
  const planToday = !!from && from === to && from === today;
  let deadline: { text: string; late: boolean } | null = null;
  if (deadlineAt) {
    try {
      const day = Temporal.Instant.from(deadlineAt).toZonedDateTimeISO(zone).toPlainDate();
      const diff = day.since(Temporal.PlainDate.from(today), { largestUnit: "days" }).days;
      if (diff < 0) deadline = { text: "Gecikti", late: true };
      else if (diff === 0) deadline = { text: "Bugün bitiyor", late: false };
      else if (diff === 1) deadline = { text: "Yarın bitiyor", late: false };
    } catch {
      deadline = null;
    }
  }
  return { planToday, deadline };
}
