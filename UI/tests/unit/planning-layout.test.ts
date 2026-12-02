import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { DayBar } from "../../src/features/planning/day-bar";
import type { Glance } from "../../src/features/planning/glance";
import type { Schedule } from "../../src/features/planning/model";
import { NowCard } from "../../src/features/planning/now-card";
import { Welcome } from "../../src/features/planning/welcome";

const state = vi.hoisted(() => ({
  hidden: null as string | null,
  createdAt: new Date().toISOString(),
  picker: undefined as undefined | { pages: { assigned: { total: number }; other: { total: number } }[] },
}));
vi.mock("../../src/features/auth/provider", () => ({
  useSession: () => ({ state: { user: { id: "owner", createdAt: state.createdAt } } }),
}));
vi.mock("../../src/features/tasks/picker", () => ({ useTaskPicker: () => ({ data: state.picker }) }));
vi.mock("../../src/lib/local-preference", () => ({ useLocal: () => state.hidden, writeLocal: vi.fn() }));

const glance: Glance = {
  localDate: "2026-12-01",
  workingRemainingSeconds: "14400",
  plannedRemainingSeconds: "5400",
  actualSeconds: "1800",
  completedItemCount: 2,
  openItemCount: 3,
  unknownEstimateCount: 0,
  unboundedItemCount: 0,
  overCapacity: false,
  hints: [],
  planningVersion: 1,
  serverNow: "2026-12-01T09:00:00Z",
};

describe("compact day summary", () => {
  test("shows the live inline labels, unknown work and a bounded thin progress line", () => {
    const html = renderToStaticMarkup(
      createElement(DayBar, {
        glance: { ...glance, plannedRemainingSeconds: 18000, unknownEstimateCount: 1 },
        calm: false,
        isToday: true,
      }),
    );
    expect(html).toContain('class="day-bar-line"');
    expect(html).toContain("Günün kalanı");
    expect(html).toContain("Planın kalanı");
    expect(html).toContain("1 tahminsiz iş");
    expect(html).toContain("Bugün biten");
    expect(html).toContain("width:100%");
    expect(html).not.toContain("day-summary-numbers");
  });

  test("zero capacity stays finite and renders no close control", () => {
    const html = renderToStaticMarkup(
      createElement(DayBar, {
        glance: { ...glance, workingRemainingSeconds: 0, plannedRemainingSeconds: 0 },
        calm: false,
        isToday: true,
      }),
    );
    expect(html).not.toContain('aria-label="Gün özetini gizle"');
    expect(html).not.toContain("day-summary-close");
    expect(html).toContain("width:0%");
    expect(html).not.toMatch(/NaN|Infinity/);
  });

  test("calm mode hides durations and progress while preserving overflow", () => {
    const html = renderToStaticMarkup(
      createElement(DayBar, { glance: { ...glance, overCapacity: true }, calm: true, isToday: true }),
    );
    expect(html).toContain("Plan bugüne sığmıyor.");
    expect(html).not.toContain('aria-label="Gün özetini gizle"');
    expect(html).not.toContain("Planın kalanı");
    expect(html).not.toContain('class="day-bar-track"');
  });
});

test("a new account reserves its welcome card on the first render before picker data arrives", () => {
  state.picker = undefined;
  const pending = renderToStaticMarkup(createElement(Welcome, { date: "2026-12-01" }));
  expect(pending).toContain("Hoş geldin");
  expect(pending).toContain('aria-busy="true"');
  expect(pending.match(/class="r2-welcome-step /g)).toHaveLength(3);
  state.picker = { pages: [{ assigned: { total: 1 }, other: { total: 0 } }] };
  const ready = renderToStaticMarkup(createElement(Welcome, { date: "2026-12-01" }));
  expect(ready).toContain('aria-label="1 / 3 adım tamam"');
  expect(ready.match(/class="r2-welcome-step /g)).toHaveLength(3);
  state.hidden = "1";
  expect(renderToStaticMarkup(createElement(Welcome, { date: "2026-12-01" }))).toBe("");
  state.hidden = null;
});

test("NowCard renders current/next timing, actions and its close control", () => {
  const block: Schedule = {
    id: "00000000-0000-0000-0000-000000000001",
    dailyPlanId: "00000000-0000-0000-0000-000000000002",
    taskId: "00000000-0000-0000-0000-000000000003",
    kind: "Work",
    state: "Planned",
    startsAt: "2026-12-01T06:30:00Z",
    endsAt: "2026-12-01T07:15:00Z",
    isFixed: false,
    isLocked: false,
    splitGroupId: null,
    originScheduleId: null,
    version: 1,
    isAutomatic: false,
    completedAt: null,
    taskSnapshot: {
      task: {
        schemaVersion: 1,
        taskId: "00000000-0000-0000-0000-000000000003",
        taskVersion: 1,
        title: "Sunumun girişini yaz",
        ancestors: [],
        project: { id: "00000000-0000-0000-0000-000000000004", name: "Ürün sunumu" },
        pool: null,
        category: null,
        tags: [],
        inputPlanningVersion: 1,
        capturedAt: null,
      },
      state: "Pending",
      hasDirectWork: true,
      directWorkCompleted: false,
      requiredForParent: true,
      directEstimatedSeconds: 2700,
      targetBudgetSeconds: null,
    },
  };
  const currentHtml = renderToStaticMarkup(
    createElement(NowCard, {
      entry: { kind: "block", block },
      now: Date.parse("2026-12-01T06:45:00Z"),
      zone: "Europe/Istanbul",
      format: "TwentyFourHour",
      canStart: true,
      start: vi.fn(),
      five: vi.fn(),
      onClose: vi.fn(),
    }),
  );
  expect(currentHtml).toContain("Şimdi");
  expect(currentHtml).toContain("09:30–10:15");
  expect(currentHtml).toContain("Sunumun girişini yaz");
  expect(currentHtml).toContain("Ürün sunumu · 45 dk");
  expect(currentHtml).toContain("5 dk ile başla");
  expect(currentHtml).toContain("Başlat");
  expect(currentHtml).toContain('aria-label="Şimdi kartını gizle"');

  const nextHtml = renderToStaticMarkup(
    createElement(NowCard, {
      entry: { kind: "block", block },
      now: Date.parse("2026-12-01T06:00:00Z"),
      zone: "Europe/Istanbul",
      format: "TwentyFourHour",
      canStart: true,
      start: vi.fn(),
    }),
  );
  expect(nextHtml).toContain("Sıradaki");
  expect(nextHtml).not.toContain('aria-label="Şimdi kartını gizle"');
});
