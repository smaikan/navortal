/** Karşılama kartı hesap açılışından sonra bu süre boyunca gösterilir. */
export const newAccountDays = 7;

/** Açılış tarihi bilinmiyorsa hesap yeni sayılmaz; eski kullanıcıya karşılama gösterilmez. */
export function isNewAccount(createdAt: string | null | undefined, now: number): boolean {
  const created = createdAt ? Date.parse(createdAt) : Number.NaN;
  return Number.isFinite(created) && now - created < newAccountDays * 86_400_000;
}
