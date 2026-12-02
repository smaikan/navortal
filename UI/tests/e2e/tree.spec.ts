import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { expect, test, request as apiRequest, type APIRequestContext, type Page } from "@playwright/test";
import { signIn } from "./helpers/session";
import type { Task } from "../../src/features/tasks/model";
import { EVIDENCE } from "./helpers/evidence";
import { trackFaults } from "./helpers/faults";
import { registerFixture } from "./helpers/fixture-account";

// Görev ağacı: yerinde çocuk ekleme, bitir/ekle/sil menüsü, hemen sürükleme ve Alt+ok taşıması.
test.describe.configure({ mode: "default" });
let setup: APIRequestContext;
let token: string;
let root: Task;
let chain: Task;
const faults = new WeakMap<Page, string[]>();
async function create(title: string, priority?: Task["priority"]): Promise<Task> {
  const r = await setup.post("/api/tasks", { data: { title, priority } });
  expect(r.status()).toBe(201);
  return r.json();
}
async function child(parentId: string, title: string): Promise<Task> {
  const parent = await setup.get(`/api/tasks/${parentId}`);
  expect(parent.status()).toBe(200);
  const r = await setup.post(`/api/tasks/${parentId}/children`, {
    data: { parentVersion: (await parent.json()).version, title, parentWorkDisposition: "PreserveDirect" },
  });
  expect(r.status()).toBe(201);
  return r.json();
}
const get = async (id: string): Promise<Task> => (await setup.get(`/api/tasks/${id}`)).json();
/** Yeni kökler 1000 kaydın sonuna gider. Senaryo kökünü ilk sayfada görmek için öne koyuyoruz. */
async function top(title: string, priority?: Task["priority"]): Promise<Task> {
  const task = await create(title, priority);
  const r = await setup.post(`/api/tasks/${task.id}/move`, {
    data: {
      version: task.version,
      parentTaskId: null,
      parentVersion: null,
      beforeSiblingId: root.id,
      parentWorkDisposition: null,
    },
  });
  expect(r.status()).toBe(200);
  return r.json();
}
const order = async (parentId: string | null) =>
  (
    (await (await setup.get(`/api/tasks/children${parentId ? `?parentId=${parentId}` : "?limit=100"}`)).json())
      .items as Task[]
  ).map(x => x.id);
test.beforeAll(async ({ browser, browserName }, info) => {
  const register = await apiRequest.newContext({ baseURL: "http://127.0.0.1:5182" });
  const auth = await registerFixture(register, "/api/auth/register", {
    data: { email: `tree-${randomUUID()}@example.test`, password: randomUUID() },
  });
  expect(auth.status()).toBe(201);
  token = (await auth.json()).accessToken;
  setup = await apiRequest.newContext({
    baseURL: "http://127.0.0.1:5182",
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  await register.dispose();
  expect((await setup.get(`${process.env.UI_E2E_BASE_URL ?? "http://127.0.0.1:3400"}/api/auth/me`)).status()).toBe(200);
  root = await create("Proje taslağı");
  const first = await child(root.id, "İlk küçük adım");
  await child(root.id, "İkinci küçük adım");
  await child(root.id, "Üçüncü küçük adım");
  await child(first.id, "İlk alt adım");
  await child(first.id, "İkinci alt adım");
  const bulk = await create("Toplu kök 0000");
  chain = await create("Derin 000");
  if (!/^adhd_ui_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? "") || !process.env.ADHD_UI_TEST_PSQL)
    throw new Error("Owned DB fixture unavailable");
  const sql = `INSERT INTO tasks SELECT (jsonb_populate_record(null::tasks,to_jsonb(seed)||jsonb_build_object('Id',gen_random_uuid(),'Title','Toplu kök '||lpad(i::text,4,'0'),'SortOrder',(i+1000)*1024))).* FROM tasks seed CROSS JOIN generate_series(1,999) i WHERE seed."Id"=:'bulk'::uuid;
  WITH RECURSIVE chain(depth,id,parent) AS (SELECT 1,gen_random_uuid(),:'chain'::uuid UNION ALL SELECT depth+1,gen_random_uuid(),id FROM chain WHERE depth<127)
  INSERT INTO tasks SELECT (jsonb_populate_record(null::tasks,to_jsonb(seed)||jsonb_build_object('Id',chain.id,'ParentTaskId',chain.parent,'Title','Derin '||lpad(chain.depth::text,3,'0'),'SortOrder',1024))).* FROM chain CROSS JOIN tasks seed WHERE seed."Id"=:'chain'::uuid;`;
  execFileSync(
    process.env.ADHD_UI_TEST_PSQL,
    ["--no-psqlrc", "--set=ON_ERROR_STOP=1", `--set=bulk=${bulk.id}`, `--set=chain=${chain.id}`],
    { input: sql, stdio: ["pipe", "pipe", "pipe"], windowsHide: true },
  );
  writeFileSync(
    `${EVIDENCE}/environment-tree-${info.project.name}.json`,
    JSON.stringify(
      {
        buildId: readFileSync(`${process.env.UI_E2E_BUILD_DIR ?? ".next"}/BUILD_ID`, "utf8").trim(),
        browserName,
        browserVersion: browser.version(),
        node: process.version,
        project: info.project.name,
        viewport: info.project.use.viewport,
        fixture: "real 3children/2grandchildren HTTP tree; owned DB bulk1000 roots +128depth chain; all user auth real",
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
const tree = (page: Page) => page.getByRole("region", { name: "Görev ağacı", exact: true });
const title = (page: Page, text: string) => page.getByRole("button", { name: `${text} ayrıntısını aç`, exact: true });
const row = (page: Page, text: string) => page.locator("[data-task-row]").filter({ has: title(page, text) });
async function expand(page: Page, text: string) {
  const toggle = page.getByRole("button", { name: `${text} alt görevlerini göster`, exact: true });
  await toggle.click();
  await expect(page.getByRole("button", { name: `${text} alt görevlerini gizle`, exact: true })).toBeVisible();
}
async function menu(page: Page, text: string, item: string) {
  await row(page, text).hover();
  await page.getByRole("button", { name: `${text} işlemleri`, exact: true }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

test("branch read errors recover in place", async ({ page }) => {
  const children = (url: URL) => url.pathname === "/api/tasks/children";
  await page.route(children, route =>
    route.fulfill({ status: 503, contentType: "application/problem+json", body: JSON.stringify({ status: 503 }) }),
  );
  await page.goto("/tasks");
  await expect(tree(page).getByRole("alert")).toContainText("Görev ağacı alınamadı.");
  await page.unroute(children);
  // İlk bağlantı yenilemesi kullanıcıdan önce dalı kurtarabilir.
  const retry = tree(page).getByRole("button", { name: "Yeniden yükle", exact: true });
  if (await retry.isVisible()) await retry.click({ timeout: 3000 }).catch(() => undefined);
  await expect(title(page, root.title)).toBeVisible();
});

test("delete asks nothing, offers Geri al and restores the same subtree", async ({ page }, info) => {
  const project = await top(`Silme projesi ${info.project.name}`);
  await child(project.id, "Silinecek adım");
  const stale = await get(project.id);
  expect(
    (
      await setup.put(`/api/tasks/${project.id}`, {
        data: {
          version: stale.version,
          title: project.title,
          description: "Başka sekmede değişti",
          priority: "High",
          deadlineAt: null,
          canSplit: true,
        },
      })
    ).status(),
  ).toBe(200);
  let prompts = 0;
  page.on("dialog", d => {
    prompts++;
    void d.dismiss();
  });
  await page.goto("/tasks");
  await menu(page, project.title, "Görevi sil");
  await expect(page.getByRole("status").filter({ hasText: "Görev silindi" })).toBeVisible();
  await expect(title(page, project.title)).toHaveCount(0);
  expect(prompts).toBe(0);
  expect((await order(null)).includes(project.id)).toBe(false);
  await page.screenshot({ path: `${EVIDENCE}/delete-toast-${info.project.name}.png` });
  await page.getByRole("button", { name: "Geri al", exact: true }).click();
  await expect(title(page, project.title)).toBeVisible();
  await expect(row(page, project.title).locator(".r2-progress")).toContainText("1 alt görevden 0 tamamlandı");
  expect((await get(project.id)).archivedAt).toBeNull();
});

test("Alt+arrows reorder, indent and outdent with focus kept on the moved task", async ({ page }, info) => {
  const parent = await top(`Klavye projesi ${info.project.name}`);
  const x = await child(parent.id, "Klavye x");
  const y = await child(parent.id, "Klavye y");
  const z = await child(parent.id, "Klavye z");
  // Sunucu makbuzu/odak, UI yenilemesi bitti demek değil. Sonraki komut satırın meşgul durumu bitince gelir.
  await page.goto("/tasks");
  await expand(page, parent.title);
  await title(page, z.title).focus();
  await page.keyboard.press("Alt+ArrowUp");
  await expect.poll(() => order(parent.id)).toEqual([x.id, z.id, y.id]);
  await expect(title(page, z.title)).toBeFocused();
  await expect(row(page, z.title)).not.toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Alt+ArrowRight");
  await expect.poll(async () => (await get(z.id)).parentTaskId).toBe(x.id);
  await expect(title(page, z.title)).toBeFocused();
  await expect(row(page, z.title)).not.toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Alt+ArrowLeft");
  await expect.poll(() => order(parent.id)).toEqual([x.id, z.id, y.id]);
  await expect(title(page, z.title)).toBeFocused();
  await expect(row(page, z.title)).not.toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Alt+ArrowDown");
  await expect.poll(() => order(parent.id)).toEqual([x.id, y.id, z.id]);
});

test("unknown move results are reconciled by reading and never replayed", async ({ page }, info) => {
  const parent = await top(`Belirsiz taşıma ${info.project.name}`);
  const first = await child(parent.id, "Belirsiz bir");
  const second = await child(parent.id, "Belirsiz iki");
  await page.goto("/tasks");
  await expand(page, parent.title);
  let writes = 0;
  await page.route(`**/api/tasks/${second.id}/move`, async route => {
    writes++;
    expect((await route.fetch()).status()).toBe(200);
    await route.abort("failed");
  });
  await title(page, second.title).focus();
  await page.keyboard.press("Alt+ArrowUp");
  await expect(page.getByRole("alert").filter({ hasText: "Kaydedilmiş olabilir" })).toBeVisible();
  expect(writes).toBe(1);
  await expect.poll(() => order(parent.id)).toEqual([second.id, first.id]);
  await expect(
    page
      .locator(`[data-task-row]`)
      .filter({ hasText: /Belirsiz (bir|iki)/ })
      .first(),
  ).toContainText(second.title);
  expect(writes).toBe(1);
});
