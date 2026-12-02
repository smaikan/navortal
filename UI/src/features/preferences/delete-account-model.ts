import { ApiError } from "../../lib/api/errors";

export type DeleteFailure = Readonly<{
  /** password hatası alanın altında gösterilir ve yeniden denenebilir. */
  field: "password" | "form";
  message: string;
  /** retry aynı pencerede yeniden denenebilir; reload sayfa yenilenmeli; uncertain sonucu giriş yaparak kontrol edilmeli. */
  next: "retry" | "reload" | "uncertain";
}>;

/** Sunucunun reddettiği her durumda hiçbir şey silinmez. Yalnız sonucu alınamayan istek belirsizdir. */
export function deleteAccountFailure(error: unknown): DeleteFailure {
  const form = (message: string, next: DeleteFailure["next"] = "retry"): DeleteFailure => ({
    field: "form",
    message,
    next,
  });
  if (!(error instanceof ApiError)) return form("Hesabın silinemedi. Yeniden dene.");
  if (error.code === "current_password_invalid")
    return { field: "password", message: "Parolan doğru değil. Hesabın silinmedi.", next: "retry" };
  if (error.status === 429) return form("Çok sık deneme yapıldı. Hesabın silinmedi. Biraz bekleyip yeniden dene.");
  if (error.code === "password_required")
    return form("Hesabını silmeden önce bir parola oluştur. Hesabın silinmedi.", "reload");
  if (error.status === 409)
    return form("Hesabın veya oturumun değişti. Hesabın silinmedi. Sayfayı yenileyip yeniden dene.", "reload");
  if (error.outcomeUnknown || error.status >= 500)
    return form(
      "Silme işleminin sonucu doğrulanamadı. Giriş yapmayı deneyerek hesabının durumunu kontrol et.",
      "uncertain",
    );
  if (error.kind === "offline") return form("Bağlantı yok. Hesabın silinmedi.");
  return form(error.message);
}
