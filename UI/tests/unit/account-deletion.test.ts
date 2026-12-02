import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSession, SESSION_MARKER_KEY, type TokenStorage } from "../../src/features/auth/session";
import { clearAccountKeys, clearDeletedAccount } from "../../src/features/auth/account-cleanup";
import { DeleteAccount } from "../../src/features/preferences/delete-account";
import { deleteAccountFailure } from "../../src/features/preferences/delete-account-model";
import { ApiError } from "../../src/lib/api/errors";

const user = { id: "owner-a", email: "person@example.test", displayName: "Kişi" };
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
const problem = (status: number, code: string) => json({ code, title: "x", status }, status);
const deleted = () => new Response(null, { status: 204 });

async function signedIn(onAccountDeleted?: (owner: string) => Promise<void> | void) {
  const data = new Map<string, string>([[SESSION_MARKER_KEY, JSON.stringify({ version: 1 })]]);
  const storage: TokenStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: key => void data.delete(key),
  };
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(json(user));
  const session = createSession({ storage: () => storage, fetch, onAccountDeleted });
  await session.initialize();
  expect(session.getSnapshot().phase).toBe("authenticated");
  return { data, fetch, session };
}
function held() {
  let finish!: (response: Response) => void;
  const response = new Promise<Response>(resolve => {
    finish = resolve;
  });
  return { response, finish: (value: Response) => finish(value) };
}

describe("account deletion session flow", () => {
  it("sends the owner and password once, cleans up, then forgets the session", async () => {
    const phases: string[] = [];
    const cleanup = vi.fn(async () => void phases.push(f.session.getSnapshot().phase));
    const f = await signedIn(cleanup);
    f.fetch.mockResolvedValueOnce(deleted());
    await f.session.deleteAccount(" parola ");
    const [url, init] = f.fetch.mock.calls[1];
    expect(url).toBe("/api/auth/delete-account");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({ expectedUserId: user.id, password: " parola " });
    expect(new Headers(init?.headers).get("X-ADHD-CSRF")).toBe("1");
    expect(cleanup).toHaveBeenCalledExactlyOnceWith(user.id);
    expect(phases).toEqual(["authenticated"]);
    expect(f.session.getSnapshot()).toMatchObject({ phase: "anonymous", user: null });
    expect(f.data.has(SESSION_MARKER_KEY)).toBe(false);
    expect(JSON.stringify([...f.data])).not.toContain("parola");
  });

  it.each([
    [400, "current_password_invalid"],
    [409, "credentials_changed"],
    [500, "internal_error"],
  ])("keeps the session and local data when the server answers %i %s", async (status, code) => {
    const cleanup = vi.fn();
    const f = await signedIn(cleanup);
    f.fetch.mockResolvedValueOnce(problem(status, code));
    await expect(f.session.deleteAccount("yanlis")).rejects.toMatchObject({ status, code });
    expect(cleanup).not.toHaveBeenCalled();
    expect(f.session.getSnapshot().phase).toBe("authenticated");
    expect(f.data.has(SESSION_MARKER_KEY)).toBe(true);
    f.fetch.mockResolvedValueOnce(deleted());
    await f.session.deleteAccount("123456");
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it("reports an unanswered request as unknown without clearing anything", async () => {
    const cleanup = vi.fn();
    const f = await signedIn(cleanup);
    f.fetch.mockRejectedValueOnce(new TypeError("connection reset"));
    await expect(f.session.deleteAccount("123456")).rejects.toMatchObject({ kind: "network", outcomeUnknown: true });
    expect(cleanup).not.toHaveBeenCalled();
    expect(f.session.getSnapshot().phase).toBe("authenticated");
  });

  it("ends the local session without cleanup when the session had already ended", async () => {
    const cleanup = vi.fn();
    const f = await signedIn(cleanup);
    f.fetch.mockResolvedValueOnce(problem(401, "unauthorized"));
    await expect(f.session.deleteAccount("123456")).rejects.toMatchObject({ status: 401 });
    expect(cleanup).not.toHaveBeenCalled();
    expect(f.session.getSnapshot().phase).toBe("anonymous");
  });

  it("is not interrupted by other 401 answers or another tab's sign out while waiting", async () => {
    const cleanup = vi.fn();
    const f = await signedIn(cleanup);
    const answer = held();
    f.fetch.mockReturnValueOnce(answer.response);
    const pending = f.session.deleteAccount("123456");
    await expect(f.session.deleteAccount("123456")).rejects.toMatchObject({ kind: "policy" });
    f.fetch.mockResolvedValueOnce(problem(401, "unauthorized"));
    await expect(f.session.api.read("/api/auth/me")).rejects.toMatchObject({ status: 401 });
    f.data.delete(SESSION_MARKER_KEY);
    await f.session.synchronize(true, true);
    expect(f.session.getSnapshot().phase).toBe("authenticated");
    answer.finish(deleted());
    await pending;
    expect(cleanup).toHaveBeenCalledOnce();
    expect(f.session.getSnapshot().phase).toBe("anonymous");
  });

  it("restores the normal 401 handling after a rejected attempt", async () => {
    const f = await signedIn();
    f.fetch.mockResolvedValueOnce(problem(400, "current_password_invalid"));
    await expect(f.session.deleteAccount("yanlis")).rejects.toBeInstanceOf(ApiError);
    f.fetch.mockResolvedValueOnce(problem(401, "unauthorized"));
    await expect(f.session.api.read("/api/auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(f.session.getSnapshot().phase).toBe("anonymous");
  });

  it("forgets the session even when local cleanup fails", async () => {
    const f = await signedIn(() => Promise.reject(new Error("storage")));
    f.fetch.mockResolvedValueOnce(deleted());
    await f.session.deleteAccount("123456");
    expect(f.session.getSnapshot().phase).toBe("anonymous");
  });

  it("refuses without a verified account", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const session = createSession({
      storage: () => ({ getItem: () => null, setItem: () => {}, removeItem: () => {} }),
      fetch,
    });
    await session.initialize();
    await expect(session.deleteAccount("123456")).rejects.toMatchObject({ kind: "not-authenticated" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("deleted account browser cleanup", () => {
  afterEach(() => vi.unstubAllGlobals());
  function area(entries: Record<string, string>) {
    const data = new Map(Object.entries(entries));
    return {
      data,
      get length() {
        return data.size;
      },
      key: (index: number) => [...data.keys()][index] ?? null,
      removeItem: (key: string) => void data.delete(key),
    };
  }

  it("removes every application key and keeps the device theme and unrelated keys", () => {
    const storage = area({
      "adhd.session.v1": "1",
      "adhd.welcome.v1:owner-a": "1",
      "adhd.later.v1:2026-11-27": "{}",
      "adhd.reminder-presets.v1:owner-a": "[]",
      "adhd.push-device.v1": "id",
      "ui-theme": "dark",
      "another-app": "kept",
    });
    clearAccountKeys(storage);
    expect([...storage.data.keys()]).toEqual(["ui-theme", "another-app"]);
  });

  it("clears both storages, the push subscription and shown notifications", async () => {
    const local = area({ "adhd.tips.seen.v1": "[]", "ui-theme": "dark" });
    const tab = area({ "adhd.push-nudge.v1:owner-a": "dismissed" });
    const unsubscribe = vi.fn(async () => true);
    const close = vi.fn();
    const deleteDatabase = vi.fn();
    vi.stubGlobal("window", { localStorage: local, sessionStorage: tab, indexedDB: { deleteDatabase } });
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistration: async () => ({
          getNotifications: async () => [{ close }],
          pushManager: { getSubscription: async () => ({ unsubscribe }) },
        }),
      },
    });
    // IndexedDB bu ortamda yok; o adımların hatası kalan temizliği durdurmaz.
    await clearDeletedAccount("owner-a");
    expect([...local.data.keys()]).toEqual(["ui-theme"]);
    expect(tab.data.size).toBe(0);
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(deleteDatabase).toHaveBeenCalledWith("adhd-alert-sound-v1");
  });

  it("finishes within its deadline when storage is blocked and the worker never answers", async () => {
    vi.stubGlobal("window", {
      get localStorage(): never {
        throw new Error("blocked");
      },
      get sessionStorage(): never {
        throw new Error("blocked");
      },
    });
    vi.stubGlobal("navigator", { serviceWorker: { getRegistration: () => new Promise(() => {}) } });
    await expect(clearDeletedAccount("owner-a", 20)).resolves.toBeUndefined();
  });
});

describe("account deletion messages", () => {
  const http = (status: number, code?: string) => new ApiError("http", "x", status, code);

  it("shows a wrong password on the field and allows another attempt", () => {
    expect(deleteAccountFailure(http(400, "current_password_invalid"))).toEqual({
      field: "password",
      message: "Parolan doğru değil. Hesabın silinmedi.",
      next: "retry",
    });
  });

  it.each([
    [http(429), "retry", "Çok sık deneme"],
    [http(409, "password_required"), "reload", "parola oluştur"],
    [http(409, "account_changed"), "reload", "Sayfayı yenileyip"],
    [http(409, "credentials_changed"), "reload", "Sayfayı yenileyip"],
    [new ApiError("offline", "x"), "retry", "Bağlantı yok"],
    [new ApiError("network", "x", 0, undefined, {}, undefined, undefined, true), "uncertain", "doğrulanamadı"],
    [http(500), "uncertain", "doğrulanamadı"],
    [new Error("x"), "retry", "silinemedi"],
  ])("explains %s", (error, next, text) => {
    const failure = deleteAccountFailure(error);
    expect(failure.field).toBe("form");
    expect(failure.next).toBe(next);
    expect(failure.message).toContain(text);
    // Sonucu bilinmeyen istek dışında silinmediği söylenebilir; belirsizde böyle bir iddia olmaz.
    if (next === "uncertain") expect(failure.message).not.toContain("silinmedi");
  });
});

describe("delete account section", () => {
  it("offers deletion with an irreversible warning to a password account", () => {
    const html = renderToStaticMarkup(createElement(DeleteAccount, { hasPassword: true }));
    expect(html).toContain("Bu işlem geri alınamaz.");
    expect(html).toMatch(/<button[^>]*class="danger"[^>]*>Hesabı sil<\/button>/);
    expect(html).not.toContain('type="password"');
  });

  it("asks a passwordless account to create a password instead", () => {
    const html = renderToStaticMarkup(createElement(DeleteAccount, { hasPassword: false }));
    expect(html).toContain("Şifre oluştur");
    expect(html).not.toContain("<button");
  });
});
