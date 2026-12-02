import { clearRecipient } from "../../../public/recipient-store.js";
import { clearReceipts } from "../../../public/delivery-receipts.js";

type KeyStore = Pick<Storage, "length" | "key" | "removeItem">;

/** Uygulamanın tarayıcı kayıtları "adhd." ile başlar. Görünüm teması hesap verisi değil, bu cihazın tercihidir ve kalır. */
export function clearAccountKeys(storage: KeyStore) {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) if (key?.startsWith("adhd.")) storage.removeItem(key);
}

/** Ekranda duran bildirimler görev adı taşıyabilir; tarayıcı aboneliği de silinen hesaba aittir. */
async function clearPush() {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return;
  await Promise.allSettled([
    registration.getNotifications?.().then(shown => shown.forEach(notification => notification.close())),
    registration.pushManager?.getSubscription().then(subscription => subscription?.unsubscribe()),
  ]);
}

/** Bir adım takılsa veya hata verse bile diğerleri çalışır ve yönlendirme gecikmez. */
export async function clearDeletedAccount(owner: string, deadline = 3000) {
  for (const area of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      clearAccountKeys(area());
    } catch {
      /* Depolama engelliyse temizlenecek kayıt da yazılamamıştır. */
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const steps = [
    async () => clearRecipient(owner),
    async () => clearReceipts(owner),
    async () => void window.indexedDB.deleteDatabase("adhd-alert-sound-v1"),
    clearPush,
  ];
  await Promise.race([
    Promise.allSettled(steps.map(step => step())),
    new Promise<void>(resolve => {
      timer = setTimeout(resolve, deadline);
    }),
  ]);
  clearTimeout(timer);
}
