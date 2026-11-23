# Navortal UXAgent ilk incelemesi

Tarih: 20 Kasım 2026, Europe/Istanbul.

UXAgent, mevcut ChatGPT aboneliğiyle giriş yapılmış yerel Codex CLI üzerinden kuruldu ve Navortal'a uygulandı. Ayrı OpenAI/Anthropic API anahtarı kullanılmadı. Model yanıtları gerçek çağrılardan alındı; tarayıcı eylemleri UXAgent'ın özgün `Agent` ve Playwright yürütücüsüyle gerçekleştirildi.

## İncelenen akış

“Gün planındaki **Sunumu hazırla** görevini tamamla; ardından **Görevler → Tamamlananlar** bölümünde görevi bul.”

İki Türkçe persona kullanıldı: bilgisayarda görev uygulamalarına aşina fakat Navortal'ı ilk kez kullanan bir çalışan ve telefondan günlük işlerini izleyen yeni kullanıcı. Giriş, her koşuya özel test hesabıyla senaryo başlamadan önce gerçek formdan açıldı. Parola model girdisine dahil edilmedi.

Denemeler canlı üretim imajlarıyla açılan ayrı bir Navortal kopyasında yapıldı. Test veritabanı geçiciydi; canlı hesaplar ve görevler değiştirilmedi.

## Doğrulanmış sonuçlar

| Görünüm | Boyut | Arayüz eylemi | Hedef sonucu | Codex çağrısı |
| --- | --- | --- | --- | --- |
| Masaüstü | 1440 × 1000 | 3 | Başarılı | 22 |
| Mobil Chromium emülasyonu | 393 × 851 | 3 | Başarılı | 21 |

Her iki koşuda eylemler görev kutusunu işaretlemek, Görevler ekranına gitmek ve Tamamlananlar bölümünü açmaktı. Hedefin tamamlanması yalnız modelin beyanına bırakılmadı: API'de görev durumu `Completed` olarak okundu ve tamamlanan görevin başlığı arayüzde görünür bulundu. Tarayıcı sayfa hatası veya engellenen dış kaynak isteği kaydedilmedi. Koşular `gpt-6.1-terra` ile çalıştı.

Bu dar senaryoda doğrulanmış yeni bir ürün kusuru gözlenmedi. Bu sonuç tüm sayfaların hatasız olduğu, tüm kullanıcıların aynı başarıyı göstereceği veya kapsamlı bir UX denetiminin tamamlandığı anlamına gelmez.

### Masaüstü son ekran

![Tamamlanan görevin masaüstü görünümü](desktop-completed.png)

### Mobil son ekran

![Tamamlanan görevin mobil görünümü](mobile-completed.png)

## Araçta bulunan ve giderilen gözlem hatası

İlk pilotta UXAgent, ekranda işaretli olan kutuyu işaretlenmemiş diye tarif etti. Ekran görüntüsü ve API durumu bunun ürün hatası olmadığını gösterdi: upstream HTML ayrıştırıcısı statik `checked` niteliğini kopyalıyor, React'in canlı DOM `checked` özelliğini dikkate almıyordu.

Koşuya özel ayrıştırıcı kopyası canlı özelliği serileştirecek şekilde uyarlandı. Uygulamanın kutu durumuna veya tasarımına müdahale edilmedi. Uyarlama Chromium'da işaretleme ve geri açma durumlarıyla kontrol edildi; ardından masaüstü ve mobil koşuları doğrulandı. Pilotun bu bulgusu ürün değerlendirmesine dahil edilmedi.

## Sınırlar ve tekrar çalıştırma

- Bunlar iki simüle edilmiş kullanıcı koşusudur; insan katılımcılı araştırma veya SUS ölçümü değildir.
- Mobil koşu Chromium emülasyonudur; fiziksel Android/iPhone testi yapılmadı.
- Upstream'in sınırsız arka plan döngüsü yerine ilk adımda bir sınırlı düşünme/bellek geçişi kullanıldı. `small`/`large` çağrıları aynı Codex modelinde çalıştı; embedding yerel CPU modeliyle üretildi. Araştırma makalesinin birebir tekrarı değildir.
- Her koşu 6 arayüz eylemi ve 38 model çağrısıyla sınırlandı. Doğrulanmış koşular 43 çağrı kullandı; geliştirme pilotu 21, bağlantı kontrolü 1 ek çağrı kullandı. Bunlar aboneliğin Codex kullanım limitlerine dahildir.

[Kurulum ve çalıştırma yönergesi](../../UI/tools/uxagent/README.md).

Yerel ham kanıtlar:

- `UI/.local/uxagent/runs/20261120T024444-desktop/`
- `UI/.local/uxagent/runs/20261120T024442-mobile/`

Bu klasörlerde `result.json`, modelin yorumunu içeren `report.json`, eylemler, ekran görüntüleri, gözlem verileri ve çağrı izleri bulunur. Sonuç dosyaları kullanılan üretim imajı kimliklerini ve upstream sürümünü de kaydeder. Ham tarayıcı/oturum çıktıları Git dışında ve özel dizinlerde tutulur.

Kurulum tekrar çalıştırılarak doğrulandı. Altı entegrasyon testi, Python lint/biçim kontrolleri ve canlı DOM kutu durumunu doğrulayan Chromium kontrolü geçti. Ürün kodu bu çalışma kapsamında değiştirilmedi; commit, push veya canlıya alma yapılmadı.
