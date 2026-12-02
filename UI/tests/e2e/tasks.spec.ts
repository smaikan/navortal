import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { expect, test, request as apiRequest, type APIRequestContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signIn } from "./helpers/session";
import type { Task } from "../../src/features/tasks/model";
import { EVIDENCE } from "./helpers/evidence";
import { trackFaults } from "./helpers/faults";
import { registerFixture } from "./helpers/fixture-account";

test.describe.configure({ mode: "default" });
let setup: APIRequestContext;
let foreign: string;
let token: string;
const faults = new WeakMap<Page, string[]>();
test.beforeAll(async ({ browser, browserName }, info) => {
  const register = await apiRequest.newContext({ baseURL: "http://127.0.0.1:5182" });
  const auth = await registerFixture(register, "/api/auth/register", {
    data: { email: `tasks-${randomUUID()}@example.test`, password: randomUUID() },
  });
  expect(auth.status()).toBe(201);
  token = (await auth.json()).accessToken;
  setup = await apiRequest.newContext({
    baseURL: "http://127.0.0.1:5182",
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  const other = await registerFixture(register, "/api/auth/register", {
    data: { email: `foreign-${randomUUID()}@example.test`, password: randomUUID() },
  });
  expect(other.status()).toBe(201);
  const foreignTask = await register.post("/api/tasks", {
    headers: { Authorization: `Bearer ${(await other.json()).accessToken}` },
    data: { title: "Başka hesabın işi" },
  });
  expect(foreignTask.status()).toBe(201);
  foreign = (await foreignTask.json()).id;
  await register.dispose();
  const warm = await setup.get(`${process.env.UI_E2E_BASE_URL ?? "http://127.0.0.1:3400"}/api/auth/me`);
  expect(warm.status()).toBe(200);
  const seed = await create("Kayıt 0000");
  // Toplu veri yalnız okuma hazırlığı, koşunun rastgele DB'sinde. Kabuldeki bütün yazılar
  // gerçek HTTP komutları, sürümler, olaylar ve eşgüdüm kilitleriyle yapılır.
  if (
    !/^adhd_ui_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? "") ||
    !process.env.ADHD_UI_TEST_PSQL ||
    !/^\d+$/.test(process.env.PGPORT ?? "")
  )
    throw new Error("Owned DB fixture unavailable");
  execFileSync(process.env.ADHD_UI_TEST_PSQL, ["--no-psqlrc", "--set=ON_ERROR_STOP=1", `--set=seed=${seed.id}`], {
    input: `INSERT INTO tasks SELECT (jsonb_populate_record(null::tasks, to_jsonb(seed) || jsonb_build_object('Id', gen_random_uuid(), 'Title', 'Kayıt ' || lpad(i::text, 4, '0'), 'SortOrder', i * 1024, 'CreatedAt', now() - interval '2 days'))).* FROM tasks seed CROSS JOIN generate_series(1,999) i WHERE seed."Id" = :'seed'::uuid;`,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  writeFileSync(
    `${EVIDENCE}/environment-tasks-${info.project.name}.json`,
    JSON.stringify(
      {
        buildId: readFileSync(`${process.env.UI_E2E_BUILD_DIR ?? ".next"}/BUILD_ID`, "utf8").trim(),
        browserName,
        browserVersion: browser.version(),
        project: info.project.name,
        viewport: info.project.use.viewport,
        node: process.version,
        fixture:
          "1000 task owned DB read fixture + real HTTP writes/JWT/me; response failure scenarios explicitly injected",
      },
      null,
      2,
    ),
  );
});
test.afterAll(async () => {
  await setup?.dispose();
});
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  faults.set(page, errors);
  trackFaults(page, errors);
  await signIn(page, token);
});
test.afterEach(({ page }) => {
  expect(faults.get(page)).toEqual([]);
});
async function create(title: string, extra: Record<string, unknown> = {}): Promise<Task> {
  const response = await setup.post("/api/tasks", { data: { title, ...extra } });
  expect(response.status()).toBe(201);
  return response.json();
}
async function audit(page: Page, name: string) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  const reviewed = [];
  for (const item of result.incomplete) {
    // axe 4.14 üst katman sınırını kapatmıyor, ölçerek inceliyoruz.
    expect(item.id).toBe("color-contrast");
    for (const node of item.nodes) {
      expect(node.any.some(check => check.data?.messageKey === "elmPartiallyObscuring")).toBe(true);
      expect(node.target.length).toBe(1);
      const selector = node.target[0];
      expect([".surface-body > .muted", ".form-error > p"]).toContain(selector);
      const measurement = await page.locator(`dialog[open] ${selector}`).evaluate(element => {
        const text = getComputedStyle(element);
        const background = getComputedStyle(element.parentElement!);
        const channel = (value: number) =>
          value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4;
        const luminance = (color: string) => {
          const numbers = color.match(/[\d.]+/g)!.map(Number);
          return 0.2126 * channel(numbers[0]) + 0.7152 * channel(numbers[1]) + 0.0722 * channel(numbers[2]);
        };
        const front = luminance(text.color);
        const back = luminance(background.backgroundColor);
        const range = document.createRange();
        range.selectNodeContents(element);
        const samples = [...range.getClientRects()].flatMap(rect =>
          [rect.left + 2, rect.left + rect.width / 2, rect.right - 2].map(x => {
            const hit = document.elementFromPoint(x, rect.top + rect.height / 2);
            return hit === element || (hit !== null && element.contains(hit));
          }),
        );
        return {
          foreground: text.color,
          background: background.backgroundColor,
          backgroundImage: background.backgroundImage,
          opaque:
            background.opacity === "1" &&
            [
              "rgb(255, 255, 255)",
              "rgb(242, 242, 242)",
              "rgb(253, 236, 238)",
              "rgb(255, 244, 229)",
              "rgb(235, 244, 255)",
            ].includes(background.backgroundColor),
          ratio: (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05),
          samples,
          nativeModal: element.closest("dialog")!.matches(":modal"),
        };
      });
      expect(measurement.nativeModal).toBe(true);
      expect(measurement.opaque).toBe(true);
      expect(measurement.backgroundImage).toBe("none");
      expect(measurement.ratio).toBeGreaterThanOrEqual(4.5);
      expect(measurement.samples.length).toBeGreaterThan(0);
      expect(measurement.samples.every(Boolean)).toBe(true);
      reviewed.push({
        target: node.target,
        reason:
          "Native modal top-layer overlap measurement reviewed with actual colors and text-line hit tests; visual review also required.",
        measurement,
      });
    }
  }
  writeFileSync(
    `${EVIDENCE}/axe-tasks-${test.info().project.name}-${name}.json`,
    JSON.stringify({ violations: result.violations, incomplete: result.incomplete, reviewed }, null, 2),
  );
  expect(result.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) }))).toEqual([]);
}
async function quickAdd(page: Page) {
  await page.locator(".sidebar-quick-add:visible, .quick-open:visible").click();
  const dialog = page.getByRole("dialog", { name: "Hızlı görev ekle", exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

// Liste/ağaç seçimi veya Kaydet yok. Arama/bağlı filtre düz liste açar; panel alanı çıkışta kaydolur.
test("search read recovery, quick add 400, offline no queue, double submit and committed create response loss", async ({
  page,
  context,
}, info) => {
  await page.route("**/api/tasks?**", async route =>
    route.request().method() === "GET" &&
    !(await page.evaluate(() => document.documentElement.dataset.tasksRecovery === "yes"))
      ? route.fulfill({ status: 503, contentType: "application/problem+json", body: JSON.stringify({ status: 503 }) })
      : route.continue(),
  );
  await page.goto("/tasks?search=Kay%C4%B1t%200002");
  await expect(page.getByRole("alert").filter({ hasText: "Arama yapılamadı." })).toBeVisible();
  const recover = page.getByRole("button", { name: "Yeniden dene", exact: true });
  // İlk bağlantı kurtarması hata düğmesini değiştirebilir. Gerçek klavye tıklamasını sabit belgede izliyoruz.
  await expect(page.locator('[data-sync-state="connected"]')).toBeAttached();
  await page.evaluate(() =>
    document.addEventListener(
      "click",
      event => {
        const button = event.target instanceof Element ? event.target.closest("button") : null;
        if (button?.textContent?.trim() === "Yeniden dene" && event.isTrusted)
          document.documentElement.dataset.tasksRecovery = "yes";
      },
      { capture: true },
    ),
  );
  await recover.press("Enter");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.tasksRecovery)).toBe("yes");
  await expect(page.getByRole("button", { name: "Kayıt 0002 ayrıntısını aç", exact: true })).toBeVisible();
  await page.unroute("**/api/tasks?**");
  const dialog = await quickAdd(page);
  const input = dialog.getByLabel("Aklındaki işi yaz", { exact: true });
  const add = dialog.getByRole("button", { name: "Ekle", exact: true });
  const posts: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/tasks") {
      posts.push(request.postData()!);
      expect(request.headers()["idempotency-key"]).toBeUndefined();
    }
  });
  await input.fill("Sunucu reddi");
  await page.route("**/api/tasks", route =>
    route.request().method() === "POST"
      ? route.continue({ postData: JSON.stringify({ title: " " }) })
      : route.continue(),
  );
  await add.click();
  await expect(dialog.getByRole("alert").filter({ hasText: "Sunucu bu alanları kabul etmedi." })).toBeVisible();
  await expect(input).toHaveValue("Sunucu reddi");
  await page.unroute("**/api/tasks");
  await input.fill(`Ağdan sonra ${randomUUID()}`);
  await context.setOffline(true);
  await add.click();
  await expect(dialog.getByRole("alert").filter({ hasText: "Bağlantı yok. Değişiklik gönderilmedi;" })).toBeVisible();
  expect(posts).toHaveLength(1);
  await context.setOffline(false);
  await expect(add).toBeEnabled();
  expect(posts).toHaveLength(1);
  await page.route("**/api/tasks", async route => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    await route.abort("failed");
  });
  await input.evaluate((element: HTMLInputElement) => {
    element.form!.requestSubmit();
    element.form!.requestSubmit();
  });
  await expect(dialog.getByRole("alert").filter({ hasText: "Kaydedilmiş olabilir" })).toBeVisible();
  await expect(add).toBeDisabled();
  expect(posts).toHaveLength(2);
  await input.press("Enter");
  expect(posts).toHaveLength(2);
  await page.unroute("**/api/tasks");
  expect((await (await setup.get("/api/tasks", { params: { search: JSON.parse(posts[1]).title } })).json()).total).toBe(
    1,
  );
  await dialog.getByRole("button", { name: "Listeyi kontrol et", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "1 benzer başlık bulundu." })).toBeVisible();
  await expect(add).toBeDisabled();
  expect(posts).toHaveLength(2);
  await audit(page, "unknown-create");
  await page.screenshot({ path: `${EVIDENCE}/tasks-unknown-create-${info.project.name}.png`, fullPage: true });
  const unlock = dialog.getByRole("button", { name: "Kontrol ettim, yeniden eklemeyi aç", exact: true });
  page.once("dialog", d => d.dismiss());
  await unlock.click();
  await expect(add).toBeDisabled();
  page.once("dialog", d => d.accept());
  await unlock.click();
  await expect(input).toBeFocused();
  await expect(add).toBeEnabled();
  expect(posts).toHaveLength(2);
});
