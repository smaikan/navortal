import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { FocusFixture } from "./helpers/focus-fixture";
import type { Reminder } from "../../src/features/reminders/model";

let fx: FocusFixture;
test.beforeEach(async ({ page }) => {
  fx = await FocusFixture.create();
  await fx.login(page);
});
test.afterEach(async () => {
  await fx.api.dispose();
});

const reminderList = async () =>
  (await (await fx.api.get("/api/notifications/reminders?limit=100")).json()) as Reminder[];

test("quick reminder Enter follows edited and reordered shortcuts and never invents a time with an empty list", async ({
  page,
}) => {
  await page.goto("/reminders");
  await page.getByRole("button", { name: "Kısayolları düzenle", exact: true }).click();
  let editor = page.getByRole("form", { name: "Kısayolları düzenle", exact: true });
  await editor.getByLabel("1. kısayol süresi", { exact: true }).fill("45");
  await editor.getByRole("button", { name: "Kaydet", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Hızlı hatırlatma", exact: true });
  await expect(page.getByText("Enter: 45 dk sonra.", { exact: true })).toBeVisible();
  const title = `Enter ${randomUUID()}`;
  const before = Date.now();
  await input.fill(title);
  await input.press("Enter");
  await expect.poll(async () => (await reminderList()).some(r => r.title === title)).toBe(true);
  const saved = (await reminderList()).find(r => r.title === title)!;
  expect(Date.parse(saved.dueAt) - before).toBeGreaterThanOrEqual(45 * 60000);
  expect(Date.parse(saved.dueAt) - before).toBeLessThan(46 * 60000 + 5000);
  await page.getByRole("button", { name: "Kısayolları düzenle", exact: true }).click();
  editor = page.getByRole("form", { name: "Kısayolları düzenle", exact: true });
  await editor.getByRole("button", { name: /^1\. kısayolu sürükleyerek/ }).press("ArrowDown");
  await editor.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.getByText("Enter: 1 saat sonra.", { exact: true })).toBeVisible();
  const reordered = `${title} sıralı`;
  const reorderedAt = Date.now();
  await input.fill(reordered);
  await input.press("Enter");
  await expect.poll(async () => (await reminderList()).some(r => r.title === reordered)).toBe(true);
  const reorderedDue = Date.parse((await reminderList()).find(r => r.title === reordered)!.dueAt) - reorderedAt;
  expect(reorderedDue).toBeGreaterThanOrEqual(60 * 60000);
  expect(reorderedDue).toBeLessThan(61 * 60000 + 5000);
  await page.getByRole("button", { name: "Kısayolları düzenle", exact: true }).click();
  editor = page.getByRole("form", { name: "Kısayolları düzenle", exact: true });
  for (let i = 0; i < 3; i++) await editor.getByRole("button", { name: "1. kısayolu sil", exact: true }).click();
  await editor.getByRole("button", { name: "Kaydet", exact: true }).click();
  await input.fill("Zamansız kayıt oluşmasın");
  await input.press("Enter");
  await expect(page.locator(".reminder-quick").getByRole("alert")).toContainText("Önce bir zaman kısayolu ekle");
  expect(await reminderList()).toHaveLength(2);
});

test("palette finds main sections and focuses the real day-plan input from another page, the same page and single-task mode", async ({
  page,
}) => {
  await page.goto("/notes");
  await expect(page.getByRole("button", { name: "İlk notunu ekle", exact: true })).toBeVisible();
  await expect(page.getByText("Başka not yok.", { exact: true })).toHaveCount(0);
  for (const label of ["Analiz", "Kategoriler", "Çalışma kayıtları", "Kullanım rehberi"]) {
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Komut paleti", exact: true });
    await dialog.getByRole("combobox").fill(label);
    await expect(dialog.getByRole("option", { name: label, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
  }
  for (const route of [null, "/planning?gorunum=tek", "/planning?gorunum=liste"]) {
    if (route) await page.goto(route);
    await expect(page.getByRole("button", { name: /^Bildirimler/ })).toBeVisible();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Komut paleti", exact: true });
    await dialog.getByRole("combobox").fill("Bugüne görev ekle");
    await dialog.getByRole("combobox").press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.locator("#plana-ekle")).toBeFocused();
    await expect(page.getByRole("radio", { name: "Liste", exact: true })).toHaveAttribute("aria-checked", "true");
  }
});
