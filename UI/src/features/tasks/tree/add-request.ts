/** Sayfa başlığındaki "Görev ekle" düğmesi ağaçtaki satır içi eklemeyi açar. Ağaç henüz yoksa istek bekler. */
const event = "tasks:add-request";
let pending = false;
export function requestTaskAdd() {
  pending = true;
  window.dispatchEvent(new Event(event));
}
/** Ağaç bağlanınca bekleyen isteği tüketir ve sonraki istekleri dinler. */
export function listenTaskAdd(open: () => void) {
  const run = () => {
    if (!pending) return;
    pending = false;
    open();
  };
  run();
  window.addEventListener(event, run);
  return () => window.removeEventListener(event, run);
}
