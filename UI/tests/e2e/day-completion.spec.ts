import { randomUUID } from "node:crypto";
import { Temporal } from "temporal-polyfill";
import { test, expect } from "@playwright/test";
import { FocusFixture } from "./helpers/focus-fixture";

let fx: FocusFixture;
const date = () => Temporal.Now.plainDateISO("Europe/Istanbul").toString();
test.beforeEach(async ({ page }) => {
  fx = await FocusFixture.create();
  await fx.login(page);
});
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "wait" });
  await fx?.api.dispose();
});

test("plan checkbox follows task completion, reopening elsewhere and completion again", async ({ page }) => {
  const task = await fx.task();
  const response = await fx.api.post(`/api/daily-plans/${date()}/items`, { data: { taskId: task.id } });
  expect(response.status()).toBe(201);
  await page.goto("/planning");
  const box = page.getByRole("checkbox", { name: `${task.title} plan öğesi bitti`, exact: true });
  const state = async () => await (await fx.api.get(`/api/tasks/${task.id}`)).json();
  await expect(box).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route("**/api/daily-plans/*/overview", async route => {
    await gate;
    await route.continue();
  });
  try {
    await box.check();
    await expect.poll(async () => (await state()).state).toBe("Completed");
    await expect(box).toBeChecked();
    const current = await state();
    expect(
      (
        await fx.api.post(`/api/tasks/${task.id}/state`, {
          data: { version: current.version, action: "Reopen" },
        })
      ).status(),
    ).toBe(200);
  } finally {
    release();
  }
  // The same mounted row must accept the server state after its local write settles.
  await expect(box).not.toBeChecked();
  await page.reload();
  await expect(box).not.toBeChecked();
  await box.check();
  await expect.poll(async () => (await state()).state).toBe("Completed");
  await page.reload();
  await expect(box).toBeChecked();
});

test("queued parent completion and child reopening both persist without stale versions", async ({ page }) => {
  const rootResponse = await fx.api.post("/api/tasks", { data: { title: `Ana görev ${randomUUID().slice(0, 8)}` } });
  expect(rootResponse.status()).toBe(201);
  const root = await rootResponse.json();
  const childResponse = await fx.api.post(`/api/tasks/${root.id}/children`, {
    data: { title: `Alt görev ${randomUUID().slice(0, 8)}`, parentVersion: root.version },
  });
  expect(childResponse.status()).toBe(201);
  const child = await childResponse.json();
  const day = await (await fx.api.get(`/api/daily-plans/${date()}`)).json();
  expect(
    (
      await fx.api.post(`/api/daily-plans/${date()}/entries`, {
        headers: { "Idempotency-Key": randomUUID() },
        data: { taskId: root.id, scope: "Subtree", expectedPlanningVersion: day.planningVersion },
      })
    ).status(),
  ).toBe(200);
  await page.goto("/planning");
  const parentBox = page.getByRole("checkbox", { name: `${root.title} plan öğesi bitti`, exact: true });
  const childBox = page.getByRole("checkbox", { name: `${child.title} plan öğesi bitti`, exact: true });
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route("**/api/day-items/*/complete", async route => {
    await gate;
    await route.continue();
  });
  const reopened = page.waitForResponse(
    response => response.url().endsWith("/reopen") && response.request().method() === "POST",
  );
  try {
    await parentBox.check();
    await childBox.check();
    await childBox.uncheck();
  } finally {
    release();
  }
  expect((await reopened).status()).toBe(200);
  await expect.poll(async () => (await (await fx.api.get(`/api/tasks/${child.id}`)).json()).state).toBe("Pending");
  await expect(childBox).not.toBeChecked();
  await expect(page.locator(".r2-plan-row [role=alert]")).toHaveCount(0);
  await page.reload();
  await expect(childBox).not.toBeChecked();
  await expect(parentBox).not.toBeChecked();
});

test("timed plan checkbox completes the real task and persists after reload", async ({ page }) => {
  const task = await fx.task();
  const day = await (await fx.api.get(`/api/daily-plans/${date()}`)).json();
  const response = await fx.api.post("/api/schedules", {
    headers: { "Idempotency-Key": randomUUID() },
    data: {
      localDate: date(),
      taskId: task.id,
      kind: "Work",
      startsAt: `${date()}T09:00:00+03:00`,
      endsAt: `${date()}T09:30:00+03:00`,
      expectedPlanningVersion: day.planningVersion,
      allowConflicts: true,
    },
  });
  expect(response.status()).toBe(201);
  await page.goto("/planning");
  const box = page.getByRole("checkbox", { name: `${task.title} plan öğesi bitti`, exact: true });
  await box.check();
  await expect.poll(async () => (await (await fx.api.get(`/api/tasks/${task.id}`)).json()).state).toBe("Completed");
  await page.reload();
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect.poll(async () => (await (await fx.api.get(`/api/tasks/${task.id}`)).json()).state).toBe("Pending");
  await page.reload();
  await expect(box).not.toBeChecked();
});

test("rejected completion restores the unchecked row without changing the real task", async ({ page }) => {
  const task = await fx.task();
  expect((await fx.api.post(`/api/daily-plans/${date()}/items`, { data: { taskId: task.id } })).status()).toBe(201);
  await page.goto("/planning");
  await page.route("**/api/day-items/*/complete", route =>
    route.fulfill({
      status: 409,
      contentType: "application/problem+json",
      body: JSON.stringify({ code: "version_conflict" }),
    }),
  );
  const box = page.getByRole("checkbox", { name: `${task.title} plan öğesi bitti`, exact: true });
  await box.check();
  await expect(page.locator(".r2-plan-row [role=alert]")).toContainText("Plan başka bir yerde değişti");
  await expect(box).not.toBeChecked();
  expect((await (await fx.api.get(`/api/tasks/${task.id}`)).json()).state).toBe("Pending");
  await page.reload();
  await expect(box).not.toBeChecked();
});
