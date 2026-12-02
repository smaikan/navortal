import { describe, expect, it } from "vitest";
import { isNewAccount, newAccountDays } from "../../src/features/planning/new-account";

const now = Date.parse("2026-11-27T12:00:00Z");
const ago = (milliseconds: number) => new Date(now - milliseconds).toISOString();
const day = 86_400_000;

describe("isNewAccount", () => {
  it("accepts an account opened within the welcome window", () => {
    expect(isNewAccount(ago(0), now)).toBe(true);
    expect(isNewAccount(ago(newAccountDays * day - 1000), now)).toBe(true);
  });

  it("rejects an older account", () => {
    expect(isNewAccount(ago(newAccountDays * day), now)).toBe(false);
    expect(isNewAccount("2026-01-01T00:00:00+00:00", now)).toBe(false);
  });

  it("rejects an unknown opening date", () => {
    expect(isNewAccount(undefined, now)).toBe(false);
    expect(isNewAccount(null, now)).toBe(false);
    expect(isNewAccount("", now)).toBe(false);
    expect(isNewAccount("not a date", now)).toBe(false);
  });
});
