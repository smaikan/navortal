# Navortal inceleme bulgularının uygulanması — 22 Kasım 2026

UX-01–UX-06 uygulandı. UX-07, kullanıcının tercihi doğrultusunda değişmedi: site içindeki bulunamadı sayfası HTTP 200 döndürmeye devam ediyor. Tasarım ve modal yapısı korunuyor. Commit, push ve canlıya alma yapılmadı.

| Bulgu | Son davranış                                                                                                                                                                                                                                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX-01 | Gelen kutusu teslim zamanına göre sıralanıyor. Ertelemenin yeni turu aynı zaman anlamıyla gösteriliyor. Panel, her yüklenen sayfanın ilk görüntüsünü tek istekle okuyor; yüklenmeyen sayfalar ve sonraki gelişler okunmamış kalıyor. Gecikmiş makbuz yeni erteleme turunu okuyamıyor; eski GET, doğrulanmış kayıt/sürüm makbuzunu ezemiyor. |
| UX-02 | Enter, düzenlenmiş ve sırası değiştirilmiş ilk zaman kısayolunu kullanıyor. Kullanacağı süre görünür. Kısayol yoksa gizli bir varsayılanla kayıt oluşturmuyor.                                                                                                                                                                              |
| UX-03 | “Bugüne görev ekle” mevcut plan girişine odaklanıyor; başka sayfadan ve Tek görev görünümünden gerektiğinde Liste görünümünü açıyor.                                                                                                                                                                                                        |
| UX-04 | Rehber gün planındaki görev/alt görev tamamlamasını doğru anlatıyor. Hatırlatmadaki olmayan görev bağlama adımı kaldırıldı; not ekleme ve ekran adları güncellendi.                                                                                                                                                                         |
| UX-05 | Palet ana bölümleri gezinmeyle aynı tanımdan alıyor; Analiz, Kategoriler, Çalışma kayıtları ve Kullanım rehberi bulunabiliyor.                                                                                                                                                                                                              |
| UX-06 | Boş Notlar kararı sabit kategori sayısından değil, yüklenen not bölümlerinin gerçek toplamlarından veriliyor. İlk not eylemi doğru durumda gösteriliyor; ek bir API sorgusu gerekmiyor.                                                                                                                                                     |

Bildirimler için `POST /api/notifications/read-visible` eklendi. En fazla 100 benzersiz bildirim kimliği ve teslim turu kabul ediyor; başka hesaba ait/bilinmeyen kimlikte bütün işlem iptal ediliyor. Zaten okunmuş kaydın sürümü tekrar artırılmıyor. Mevcut `read-all` sözleşmesi korunuyor; panel artık bu komutu otomatik çağırmıyor. OpenAPI, istemci tipleri ve işlem politikaları eşitlendi. Veritabanı migration'ı gerekmedi.

Eski testlerde yapılan düzeltmeler:

- Geçmiş özel gün bölümünü açma ve işlemler düğmesini adıyla seçme.
- Footer'ın boş dekoratif şeridini ve görev satırının bir piksellik ayırıcısını sınırlı biçimde tanıma. Gerçek kontrast sınırı ve metin görünürlüğü kontrolü korunuyor; SVG geometrisi ile ekran okuyucuya özel gizli etiketler görünür metin olarak ölçülmüyor. Üç haneli renk kodları da ölçülüyor.
- Bildirim açılış testlerinin yüklenen sayfa sözleşmesine uyarlanması; gecikmiş yanıt, yeni geliş, belirsiz sonuç ve sayfa dışında kalan kayıt kontrolleri.
- Bulunamadı yanıtının kullanıcı tarafından istenen HTTP 200 beklentisine uyarlanması; güvenlik başlığı kontrollerinin korunması.
- Hazırlık API adresinin ortamdan alınabilmesi.
- Gerçek Playwright paketini soğuk yükleyen birim testine, yük altında tekrarlanan süre aşımı için 15 saniyelik sınır verilmesi; doğrulamalar korunuyor.

Doğrulama sonuçları:

- UI birim testleri: **85 dosya, 963/963**.
- İlgili API entegrasyon testleri: **26 farklı test doğrulandı**. İlk koşuda 25 geçti; eski teknik plan bildirimi beklentisi düzeltildikten sonra kalan test geçti.
- Masaüstü ve mobil Chromium: **48 farklı senaryo doğrulandı**. Son geniş koşuda 45/48 geçti; iki özel gün seçicisi ve bir metin görünürlüğü yardımcısı düzeltildikten sonraki takipte 4/4 geçti. Birleştirilmiş son durum 48/48; bütün depo E2E paketi çalıştırılmadı.
- Üretim derlemesi, TypeScript, ilgili ESLint/Prettier, API tip üretimi uyumu ve diff kontrolleri geçti.
- UI test kopyasının ürün kaynakları, test edilen son derlemeyle eşleştirildi. Canlı kullanıcı verileri kullanılmadı. Mobil kontroller tarayıcı emülasyonudur; WebView sınır testleri gerçek cihaz testi değildir.

Ayrı kalan kontroller:

- Next.js derlemesi mevcut sürüm için güvenlik güncellemesi uyarısı verdi; tekrar koşulduğunda derleme tamamlandı. Paket sürümü bu işte değiştirilmedi.
- Depo genelindeki doküman doğrulayıcısı, eski örnekler, genel DTO açıklaması ve eksik eski kanıt bağlantıları nedeniyle **17 hata** bildiriyor. Bu kontrol yeşil değil. İlgili eski OpenAPI işlemlerinin/şemalarının bu değişiklikte aynı kaldığı doğrulandı.
- Dış web push, Firebase veya SMTP teslimi ve fiziksel Android/iPhone denenmedi.

[Makine tarafından okunabilir doğrulama sonuçları](dogrulama-2026-11-22.json).

Çalışmaya ait geçici test sunucuları, PostgreSQL konteyneri ve özel çalışma zamanı yapılandırması kaldırıldı. Canlı ana sayfa son kontrolde HTTP 200 döndü.
