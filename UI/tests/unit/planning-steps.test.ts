import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { withHintNote, type Glance, type Hint } from "../../src/features/planning/glance";
import { OneThing } from "../../src/features/planning/one-thing";
import { StepHints } from "../../src/features/planning/step-hints";
import { stepAction, stepDetails, stepDraft, stepModes } from "../../src/features/planning/step-model";
import type { DayItem } from "../../src/features/planning/model";

const hint: Hint = {
  taskId: "task",
  energyDemand: null,
  nextStep: { noteId: "first", text: "Sıradaki küçük adım: Dosyayı aç", version: 3, dueAt: null },
  followUpStep: { noteId: "follow", text: "Başlığı yaz", version: 1, dueAt: null },
  note: { noteId: "note", text: "Kaynak belge\nİkinci satır", version: 2, dueAt: "2026-12-02T09:00:00Z" },
};
afterEach(() => vi.unstubAllGlobals());

describe("planning step displays", () => {
  test("labels, note kinds and tones distinguish first step, follow-up and ordinary task note in this order", () => {
    expect(stepModes.map(mode => [stepDetails[mode].label, stepDetails[mode].kind, stepDetails[mode].tone])).toEqual([
      ["İlk Adım:", "NextStep", "primary"],
      ["Sonraki Adım:", "FollowUpStep", "teal"],
      ["Not:", "Task", "amber"],
    ]);
    const html = renderToStaticMarkup(createElement(StepHints, { hint, compact: true }));
    expect(html.indexOf("İlk Adım:")).toBeLessThan(html.indexOf("Sonraki Adım:"));
    expect(html.indexOf("Sonraki Adım:")).toBeLessThan(html.indexOf("Not:"));
    expect(html).toContain('class="r2-chip step step-primary"');
    expect(html).toContain('class="r2-chip step step-teal"');
    expect(html).toContain('class="r2-chip step step-amber"');
    expect(html).not.toContain("Sıradaki küçük adım:");
    expect(renderToStaticMarkup(createElement(StepHints))).toBe("");
  });

  test("compact hints expose the full long text; cards keep the same block and edit affordance for each kind", () => {
    const text = "Uzun bir not ".repeat(100);
    const longHint = { ...hint, note: { noteId: "note", text, version: 1, dueAt: null } };
    const compact = renderToStaticMarkup(createElement(StepHints, { hint: longHint, compact: true }));
    expect(compact).toContain(`title="Not: ${text}"`);
    const card = renderToStaticMarkup(createElement(StepHints, { hint: longHint, edit: () => {} }));
    expect(card.match(/class="one-thing-step step-/g)).toHaveLength(3);
    for (const mode of stepModes) expect(card).toContain(`aria-label="${stepDetails[mode].edit}"`);
    expect(card).toContain(text);
  });

  test("existing values switch the actions to edit and initialize the editor with their own text", () => {
    expect(stepModes.map(mode => stepAction(undefined, mode))).toEqual([
      "İlk adımı yaz",
      "Sonraki adımı yaz",
      "Not yapıştır",
    ]);
    expect(stepModes.map(mode => stepAction(hint, mode))).toEqual([
      "İlk adımı düzenle",
      "Sonraki adımı düzenle",
      "Notu düzenle",
    ]);
    expect(stepDraft("first", hint).initialText).toBe("Dosyayı aç");
    expect(stepDraft("followUp", hint).initialText).toBe("Başlığı yaz");
    const readText = vi.fn();
    vi.stubGlobal("navigator", { clipboard: { readText } });
    expect(stepDraft("note", hint).initialText).toBe("Kaynak belge\nİkinci satır");
    expect(readText).not.toHaveBeenCalled();
  });

  test("carries the existing note so editing updates it instead of adding a new one", () => {
    expect(stepDraft("first", hint).existing).toEqual(hint.nextStep);
    expect(stepDraft("note", hint).existing).toEqual({
      noteId: "note",
      text: "Kaynak belge\nİkinci satır",
      version: 2,
      dueAt: "2026-12-02T09:00:00Z",
    });
    expect(stepDraft("followUp", { ...hint, followUpStep: null }).existing).toBeUndefined();
  });
});

describe("saved step cache patch", () => {
  test("a saved step, follow-up or pasted note shows on its own task at once without touching other tasks", () => {
    const glance = { hints: [hint, { taskId: "other", energyDemand: null, nextStep: null }] } as unknown as Glance;
    const saved = { noteId: "new", text: "Yapıştırılan not", version: 1, dueAt: null };
    const next = withHintNote(glance, "task", "note", saved);
    expect(next.hints[0]).toEqual({ ...hint, note: saved });
    expect(next.hints[1]).toBe(glance.hints[1]);
    expect(withHintNote(next, "task", "followUpStep", saved).hints[0].followUpStep).toEqual(saved);
    expect(withHintNote(glance, "missing", "note", saved)).toBe(glance);
  });

  test("the edited kind is replaced in place by its editor while the other hints stay visible", () => {
    const html = renderToStaticMarkup(
      createElement(StepHints, {
        hint,
        edit: () => {},
        editing: { mode: "followUp", editor: createElement("form", { id: "editor" }) },
      }),
    );
    expect(html).toContain("İlk Adım:");
    expect(html).not.toContain("Sonraki Adım:");
    expect(html).toContain("Not:");
    expect(html.indexOf("İlk Adım:")).toBeLessThan(html.indexOf('id="editor"'));
    expect(html.indexOf('id="editor"')).toBeLessThan(html.indexOf("Not:"));
  });
});

describe("paste intent", () => {
  test("reads the clipboard once on a new note intent, preserving multiline text", async () => {
    const readText = vi.fn().mockResolvedValue("Pano notu\nİkinci satır");
    vi.stubGlobal("navigator", { clipboard: { readText } });
    stepDraft("first");
    stepDraft("followUp");
    expect(readText).not.toHaveBeenCalled();
    const draft = stepDraft("note");
    expect(readText).toHaveBeenCalledTimes(1);
    expect(draft.initialText).toBe("");
    expect(await draft.clipboard).toBe("Pano notu\nİkinci satır");
  });

  test.each([
    { clipboard: undefined },
    { clipboard: { readText: () => Promise.reject(new Error("Permission denied")) } },
    {
      clipboard: {
        readText: () => {
          throw new Error("Unavailable");
        },
      },
    },
  ])("unavailable or denied clipboard keeps an empty editable draft: %j", async navigator => {
    vi.stubGlobal("navigator", navigator);
    const draft = stepDraft("note");
    expect(draft.initialText).toBe("");
    expect(await draft.clipboard).toBe("");
  });
});

test("one-thing hides untimed metadata, keeps timed item ranges, and orders its four secondary actions", () => {
  const item = {
    id: "item",
    taskId: "task",
    taskTitle: "Planlanan görev",
    directEstimatedSeconds: 1800,
    completedAt: null,
  } as DayItem;
  const props = {
    date: "2026-12-01",
    zone: "Europe/Istanbul",
    format: "24h",
    entries: [{ kind: "item" as const, item }],
    currentKey: null,
    hints: new Map([["task", hint]]),
    canStart: true,
    supportsEnabled: true,
    now: Date.parse("2026-12-01T09:00:00Z"),
    start: () => {},
    finish: async () => {},
    five: () => {},
  };
  const untimed = renderToStaticMarkup(createElement(OneThing, props));
  expect(untimed).toContain("Sıradaki");
  expect(untimed).not.toContain("Saatsiz");
  expect(untimed).not.toContain('class="muted"');
  const actions = untimed.slice(untimed.indexOf('class="one-thing-small"'));
  expect(actions.indexOf("İlk adımı düzenle")).toBeLessThan(actions.indexOf("Sonraki adımı düzenle"));
  expect(actions.indexOf("Sonraki adımı düzenle")).toBeLessThan(actions.indexOf("Notu düzenle"));
  expect(actions.indexOf("Notu düzenle")).toBeLessThan(actions.indexOf("Sadece 5 dakika"));
  const timed = renderToStaticMarkup(
    createElement(OneThing, {
      ...props,
      entries: [{ kind: "item", item: { ...item, startsAt: "2026-12-01T09:00:00Z", endsAt: "2026-12-01T10:00:00Z" } }],
    }),
  );
  expect(timed).toContain("12:00");
  expect(timed).toContain("–13:00");
});
