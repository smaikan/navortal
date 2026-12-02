import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { SESSION_MARKER_KEY } from "../../src/features/auth/session";
import { assertSignedInAccount, sessionCookie, signIn } from "./helpers/session";
import { EVIDENCE } from "./helpers/evidence";
import { expectDecorOnly } from "./helpers/decor-contrast";

test.beforeAll(async ({ browser, browserName }, worker) => {
  writeFileSync(
    `${EVIDENCE}/environment-${worker.project.name}-${worker.workerIndex}.json`,
    JSON.stringify(
      {
        browserName,
        browserVersion: browser.version(),
        project: worker.project.name,
        node: process.version,
        platform: process.platform,
        buildId: readFileSync(`${process.env.UI_E2E_BUILD_DIR ?? ".next"}/BUILD_ID`, "utf8").trim(),
        viewport: worker.project.use.viewport,
        locale: "tr-TR",
        timeZone: "Europe/Istanbul",
        fixture: "isolated synthetic accounts; tokens stay in memory/browser storage only",
      },
      null,
      2,
    ) + "\n",
  );
});
async function axe(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(result.violations.map(x => ({ id: x.id, impact: x.impact, nodes: x.nodes.map(n => n.target) }))).toEqual([]);
  await expectDecorOnly(page, result.incomplete);
}

test("auth form validation, keyboard, mobile reflow and noindex", { tag: "@smoke" }, async ({ page }, info) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Kendi alanını oluştur" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await page.content()).not.toContain('"accessToken":');
  await page.getByRole("button", { name: "Hesap oluştur", exact: true }).click();
  await expect(page.getByLabel("E-posta", { exact: true })).toBeFocused();
  await expect(page.getByText("E-posta adresini yaz.", { exact: true })).toBeVisible();
  await page.getByLabel("E-posta", { exact: true }).fill("reader@example.test");
  await page.getByLabel("Parola", { exact: true }).fill("12345");
  await page.getByRole("button", { name: "Parolayı göster" }).click();
  await expect(page.getByLabel("Parola", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Parolayı gizle" }).click();
  await page.getByRole("button", { name: "Hesap oluştur", exact: true }).click();
  await expect(page.getByText("Parola en az 6 karakter olmalı.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Parola", { exact: true })).toBeFocused();
  await axe(page);
  await page.getByLabel("Parola", { exact: true }).fill("");
  await page.screenshot({ path: `${EVIDENCE}/register-validation-${info.project.name}.png`, fullPage: true });
  for (const width of info.project.name === "chromium" ? [320, 390, 768, 1440] : []) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await page.screenshot({ path: `${EVIDENCE}/register-${width}.png`, fullPage: true });
  }

  await page.goto("/login");
  const password = page.getByLabel("Parola", { exact: true });
  const recovery = page.getByRole("link", { name: "Parolamı unuttum", exact: true });
  await expect(recovery).toHaveCount(1);
  await expect(recovery).toBeVisible();
  const field = (await password.boundingBox())!;
  const link = (await recovery.boundingBox())!;
  expect(link.y).toBeGreaterThanOrEqual(field.y + field.height);
  expect(Math.abs(link.x + link.width - field.x - field.width)).toBeLessThan(2);
  await page.getByRole("button", { name: "Parolayı göster" }).focus();
  await page.keyboard.press("Tab");
  await expect(recovery).toBeFocused();
  await axe(page);
  await page.screenshot({ path: `${EVIDENCE}/login-${info.project.name}.png`, fullPage: true });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/forgot-password$/);
});

test("bootstrap outage preserves token and explicit retry recovers the real user", async ({ page, request }) => {
  const email = `recovery-${randomUUID()}@example.test`;
  const response = await request.post("/api/auth/register", { data: { email, password: randomUUID() } });
  // Yanıt gövdesini veya token değerini teste/rapora eklemiyoruz.
  expect(response.status()).toBe(201);
  const auth = (await response.json()) as { accessToken: string };
  await signIn(page, auth.accessToken);
  let release!: () => void;
  const wait = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route("**/api/auth/me", async route => {
    await wait;
    await route.abort("failed");
  });
  await page.goto("/planning");
  // Kabuk ve başlık hemen görünür. Durum satırı ekran okuyucu içindir.
  await expect(page.getByRole("status")).toHaveText("Çalışma alanın açılıyor…");
  await expect(page.locator("#main h1")).toHaveText("Gün Planlama");
  await expect(page.getByRole("button", { name: "Hesap menüsü" })).toHaveCount(0);
  release();
  await expect(page.getByRole("heading", { name: "Çalışma alanına bağlanılamadı" })).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key) !== null, SESSION_MARKER_KEY)).toBe(true);
  expect(await sessionCookie(page.context())).toBeDefined();
  await axe(page);
  await page.unroute("**/api/auth/me");
  await page.getByRole("button", { name: "Yeniden dene" }).click();
  await assertSignedInAccount(page, email);
});

test("invalid session cookie 401 clears locally and retains safe app return context", async ({ page }) => {
  await signIn(page, "invalid-test-access");
  await page.goto("/planning?taskId=sample");
  await expect(page.getByRole("heading", { name: "Hesabına giriş yap" })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("next")).toBe("/planning?taskId=sample");
  expect(await page.evaluate(key => localStorage.getItem(key) === null, SESSION_MARKER_KEY)).toBe(true);
  expect(await sessionCookie(page.context())).toBeUndefined();
});

test("400 field errors and429 waiting remain actionable without exposing raw errors", async ({ page }) => {
  await page.goto("/login");
  await page.route("**/api/auth/session/login", route =>
    route.fulfill({
      status: 400,
      contentType: "application/problem+json",
      json: { errors: { Email: ["E-posta adresini kontrol et."] }, code: "validation_error" },
    }),
  );
  await page.getByLabel("E-posta", { exact: true }).fill("person@example.test");
  await page.getByLabel("Parola", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await expect(page.getByText("E-posta adresini kontrol et.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("E-posta", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("main form")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByLabel("Parola", { exact: true })).toHaveValue("");
  await page.unroute("**/api/auth/session/login");
  await page.route("**/api/auth/session/login", route =>
    route.fulfill({ status: 429, headers: { "Retry-After": "120" }, body: "" }),
  );
  await page.getByLabel("Parola", { exact: true }).fill("123456");
  await expect(page.getByLabel("Parola", { exact: true })).toHaveValue("123456");
  const throttled = page.waitForResponse(
    response =>
      new URL(response.url()).pathname === "/api/auth/session/login" && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  expect((await throttled).status()).toBe(429);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Çok sık deneme");
  await expect(page.getByRole("button", { name: "Giriş yap", exact: true })).toBeDisabled();
  await axe(page);
});
