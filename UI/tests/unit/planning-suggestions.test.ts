import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import type { PickerRow } from "../../src/features/tasks/picker";
import type { DayActions } from "../../src/features/planning/day-actions";
import { SuggestionsCard, suggestionMeta } from "../../src/features/planning/suggestions-card";

const state = vi.hoisted(() => ({
  pages: undefined as
    | undefined
    | {
        assigned: { items: PickerRow[]; offset: number; limit: number; total: number };
        other: { items: PickerRow[]; offset: number; limit: number; total: number };
      }[],
  isFetchingNextPage: false,
}));

vi.mock("../../src/features/tasks/picker", async importOriginal => {
  const actual = await importOriginal<typeof import("../../src/features/tasks/picker")>();
  return {
    ...actual,
    useTaskPicker: () => ({
      data: state.pages ? { pages: state.pages } : undefined,
      isFetchingNextPage: state.isFetchingNextPage,
      fetchNextPage: vi.fn(),
    }),
  };
});

const actions = {
  pending: null,
  uncertainCreate: false,
  add: vi.fn(),
} as unknown as DayActions;

const row = (id: string, title: string, extra: Partial<PickerRow> = {}): PickerRow => ({
  id,
  title,
  parentTaskId: null,
  parentTitle: null,
  directEstimatedSeconds: null,
  priority: "Normal",
  energyDemand: null,
  ...extra,
});

describe("SuggestionsCard", () => {
  test("returns nothing when there are no unassigned suggestions", () => {
    state.pages = [
      {
        assigned: { items: [row("1", "Zaten planda")], offset: 0, limit: 25, total: 1 },
        other: { items: [], offset: 0, limit: 25, total: 0 },
      },
    ];
    const html = renderToStaticMarkup(
      createElement(SuggestionsCard, {
        date: "2026-12-01",
        planned: new Set(["1"]),
        actions,
      }),
    );
    expect(html).toBe("");
  });

  test("renders mockup card markup, parent prefix, priority tone and accessible add buttons", () => {
    state.pages = [
      {
        assigned: {
          items: [
            row("a", "Bütçe tablosunu güncelle", { priority: "High", directEstimatedSeconds: 2400 }),
            row("b", "İlk alt adım", { parentTitle: "Ana proje", directEstimatedSeconds: 1500, energyDemand: "Low" }),
          ],
          offset: 0,
          limit: 25,
          total: 2,
        },
        other: { items: [], offset: 0, limit: 25, total: 0 },
      },
    ];
    const html = renderToStaticMarkup(
      createElement(SuggestionsCard, {
        date: "2026-12-01",
        planned: new Set<string>(),
        actions,
      }),
    );
    expect(html).toContain('class="day-suggestions"');
    expect(html).toContain("Bugün için öneriler");
    expect(html).toContain("Tarih aralığı bugün biten veya bekleyen işler.");
    expect(html).toContain("Bütçe tablosunu güncelle");
    expect(html).toContain('class="day-suggestions-meta urgent"');
    expect(html).toContain("Yüksek öncelik · 40 dk");
    expect(html).toContain("Ana proje › ");
    expect(html).toContain("İlk alt adım");
    expect(html).toContain("Bugüne atanmış · 25 dk · Efor: Düşük");
    expect(html).toContain('aria-label="Plana ekle: Bütçe tablosunu güncelle"');
    expect(html).toContain('aria-label="Plana ekle: İlk alt adım"');
    expect(html).toContain(">Ekle</button>");
    expect(html).not.toContain("Diğer görevleri göster");
  });

  test("shows pagination action only when more assigned tasks exist and supports non-today copy", () => {
    state.pages = [
      {
        assigned: {
          items: [row("a", "Atanmış iş", { priority: "Urgent" })],
          offset: 0,
          limit: 25,
          total: 30,
        },
        other: { items: [], offset: 0, limit: 25, total: 0 },
      },
    ];
    const html = renderToStaticMarkup(
      createElement(SuggestionsCard, {
        date: "2026-12-10",
        planned: new Set<string>(),
        actions,
        isToday: false,
      }),
    );
    expect(html).toContain("Bu güne atanmış görevler");
    expect(html).toContain("Tarih aralığı bu günü kapsayan işler.");
    expect(html).toContain("Acil öncelik");
    expect(html).toContain("Diğer görevleri göster");
  });

  test("suggestionMeta formats non-today default reason cleanly", () => {
    expect(suggestionMeta(row("x", "Görev"), false)).toEqual({ text: "Bu güne atanmış", urgent: false });
    expect(suggestionMeta(row("x", "Görev", { priority: "Urgent", directEstimatedSeconds: 900 }), true)).toEqual({
      text: "Acil öncelik · 15 dk",
      urgent: true,
    });
  });
});
