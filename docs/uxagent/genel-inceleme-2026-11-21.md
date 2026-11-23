# Navortal genel ürün ve kullanıcı deneyimi incelemesi

İlk tarama: 20 Kasım 2026. Son doğrulama: 21 Kasım 2026. Tarihler Türkiye saatine göredir.

22 Kasım uygulama durumu: [altı bulgunun düzeltmeleri ve test sonuçları](duzeltmeler-2026-11-22.md). HTTP 200 ile gösterilen bulunamadı sayfası kullanıcının tercihiyle korundu.

Navortal'ın görev, alt görev, plan, gerçek çalışma ve not akışları arasında güçlü bir bütünlük var. İncelenen temel işlemler kayıtlarını koruyor; bağlantı kesintisi ve belirsiz yanıtlar birçok yerde yanlış başarıya veya yinelenen kayda dönüşmüyor. Öncelikli sorunlar, yeni bildirimlerin görünürlüğü, kişiselleştirilmiş hatırlatmaların klavye davranışı, komut paleti ve yardım metinlerinin güncel ürünle uyuşmaması.

**Yedi doğrulanmış ürün bulgusu var: dört P2, üç P3.** P2, kullanıcının bir işi yanlış yapmasına veya önemli bir bilgiyi kaçırmasına yol açan sorunu; P3, daha düşük etkili kullanılabilirlik veya HTTP davranışı sorununu ifade eder. İncelemede P1 düzeyinde bir ürün hatası doğrulanmadı. Bu bir güvenlik sertifikası veya bütün olası durumların hatasız olduğuna ilişkin garanti değildir.

Ürün tasarımı ve işleyişi bu inceleme kapsamında değiştirilmedi. Commit, push veya canlıya alma yapılmadı.

İnceleme tamamlandıktan sonra bu çalışmaya ait beş test konteyneri, özel ağ ve geçici veritabanı kaldırıldı. Geçici hesapların giriş dosyaları silindi; rapor ve ekran kanıtları korundu. Canlı ana sayfa son kontrolde HTTP 200 döndü.

## İncelemenin dayanağı

Canlıdaki UI ve API ile aynı Docker imajları, ayrı ve geçici PostgreSQL veritabanıyla çalıştırıldı. UI imajı `719d1eadc5f5…`, API imajı `a95fea8b007c…`. Canlı kullanıcı hesabı veya üretim veritabanı üzerinde test kaydı oluşturulmadı. Canlı adreste herkese açık sayfaların HTTP yanıtları, metadata ve erişim sınırları okundu.

| Kontrol                  | Kapsam ve sonuç                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ekran envanteri          | 42 adres/görünüm üzerinden 134 planlı ekran durumu; tamamı açıldı                                                                                             |
| Hesap durumları          | Boş hesap; 1.250'den fazla görev, 60 not, 30 hatırlatma, alt görevler, sınıflandırmalar, rutinler, özel günler ve çalışma kayıtları içeren yapay hesap        |
| Ana görünümler           | 1440×1000 masaüstü/açık tema; 393×851 mobil/koyu tema                                                                                                         |
| Ek yerleşim kontrolü     | 16 bölüm × 320×700, 640×320, 768×900 ve 1920×1080: 64 durum, yatay sayfa taşması yok                                                                          |
| Otomatik erişilebilirlik | 134 temel durumda axe WCAG etiketleriyle sıfır ihlal; belirsiz `incomplete` sonuçları ayrıca incelendi                                                        |
| Tarayıcı hataları        | 134 temel durumda yakalanmış JavaScript sayfa hatası yok                                                                                                      |
| E2E                      | İlk 82 senaryoda 65 geçti, 17 başarısız; hedefli takipte altı test geçti, 12 başarısız kaldı. Birleştirilmiş 82 farklı senaryonun 68'i en az bir koşuda geçti |
| UI birim testleri        | İlk koşuda 962 testten 961'i geçti, biri süre aşımına takıldı. İlgili dosyanın iki testi son kontrolde standart süre sınırıyla geçti                          |
| İnceleme aracı           | Altı entegrasyon testi, Python lint ve format kontrolleri geçti                                                                                               |

Bu sayılar birbirine eklenerek bir başarı yüzdesi üretilmedi. Ekran açılması, kullanılabilirlik senaryosunun tamamlanması ve otomatik testin geçmesi farklı kanıtlardır. E2E grubunun tamamı yeşil değildir; nedenleri aşağıda açıkça ayrılmıştır.

Makine tarafından okunabilir kapsam ve sonuçlar: [kapsam dosyası](kapsam-2026-11-21.json). Kaynakları ve tekrar adımlarını içeren kayıtlar: [bulgu dosyası](bulgular-2026-11-21.json).

## Bölümler üzerinden değerlendirme

| Bölüm                       | İncelenen ayrıntılar                                                                                                              | Değerlendirme                                                                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ana sayfa ve ürün sayfaları | Ana sayfa, Özellikler, Nasıl çalışır, Yardım; başlık, açıklama, canonical, yapılandırılmış veri, gezinme, footer                  | İçerik sunucu HTML'inde bulunuyor. Footer'daki belirsiz kontrast ölçümleri manuel kontrol edildi. Bilinmeyen adresin HTTP durumu UX-07'de                                 |
| Giriş ve kayıt              | Gerçek formdan giriş, korunan sayfaya dönüş, parola alanları, hesap/oturum ayrımı, profil adı                                     | Giriş ve profil adı kalıcılığı doğrulandı. Google'ın canlı yapılandırması açık; gerçek Google hesabıyla giriş ve SMTP teslimi bu koşuda tamamlanmadı                      |
| Gün Planlama                | Boş/dolu plan, saatsiz ve saatli görev tamamlama, başka yerden yeniden açma, reddedilen yazının geri alınması, tek görev görünümü | Asıl görev ile plan kutusunun durumu testlerde birlikte güncellendi. Rehber hâlâ eski davranışı anlatıyor: UX-04                                                          |
| Görevler                    | Ana/alt görev ağacı, çoklu giriş, ayrıntı, tamamlama, süre toplamları, tarih alanları, tamamlananlar                              | Ana ve alt görev ilişkileri korunuyor. İlgili E2E'lerdeki iki masaüstü başarısızlığı işlevsel kayıt kontrolünden sonra axe belirsizlik denetiminde oluştu                 |
| Takvim                      | Ay ve hafta, yoğun günler, tarih gezinmesi, mobil yerleşim                                                                        | Ay/hafta ekranları ve farklı boyutlar incelendi. Haftalık görünümde yatay sayfa taşması gözlenmedi; bütün sürükleme ve çok günlük planlama kombinasyonları çalıştırılmadı |
| Çalışma sayacı ve Pomodoro  | Hazır/özel süreler, başlatma formu, bitirme/iptal, görevden ayrı çalışma kaydı, çalışma listesi                                   | Seçilen temel senaryolar geçti. Sayaç bitişi ile görev tamamlamanın ayrı tutulması arayüzde açıklanıyor. Gerçek telefon kilit ekranı ve native sayaç teslimi ölçülmedi    |
| Eisenhower Matrisi          | Boş/dolu yapı, mevcut ana ve alt görev seçimi, detay açılması, iki tema                                                           | Görevler kopyalanmadan matrise bağlanıyor; seçilen temel senaryo iki görünümde geçti                                                                                      |
| Projeler                    | Boş başlangıç, uzun ad, düzenleme, sürüm çakışması, arşiv, görev hiyerarşisi                                                      | Görev aidiyeti ve yaprak sayıları korunuyor; proje oluşturma/düzenleme ve hiyerarşi testleri geçti                                                                        |
| Havuz ve kategoriler        | Bağlı görev ağacı, ana görev bağlamı, kaldırma ve diğer sınıflandırmaların korunması                                              | Seçilen hiyerarşi kontrolleri iki görünümde geçti. Kategoriler komut paletinde bulunmuyor: UX-05                                                                          |
| Notlar                      | Kısa/ayrıntılı/toggle not, görev bağlantısı, düzenleme, silme/geri alma, çevrimdışı yazma, hesap değişimi, boş/dolu liste         | İşlem testleri geçti. Yeni hesabın boş ekranı yanıltıcı bir metin gösteriyor: UX-06                                                                                       |
| Rutin                       | Boş başlangıç önerileri, haftanın günleri, aylık 29–31 politikası, liste ve analiz bağlantısı                                     | Boş durum önerileri ve tarih kuralları seçilen E2E'lerde doğrulandı. Bütün yaz saati, geçmiş yenileme ve oluşum üretme dalları bu seçkide çalıştırılmadı                  |
| Hatırlatmalar               | Boş/dolu liste, ekleme, düzenleme, iptal, zaman kısayolları, geçmiş, mobil pencere                                                | Temel senaryolar geçti. Kişiselleştirme ile Enter davranışı uyuşmuyor: UX-02                                                                                              |
| Özel günler                 | Ay/gün alanları, yıllık tekrar, bu yıl seçimi, artık gün, geçersiz tarih, geçmiş kayıt                                            | Temel alan testleri geçti. Geçmiş bölümünü açıp 2024 tarihli tek seferlik kaydı düzenlerken yıl korundu. Eski test kapalı bölümde öğe aradığı için başarısız oluyor       |
| Bildirimler                 | Boş/dolu zil paneli, 55 kayıtla sayfalama, okundu durumu, Escape ile odağın geri dönmesi, tarayıcı kapalıyken sunucuda hazırlama  | Panel iki görünümde açıldı. Sunucu bildirimi tarayıcı olmadan hazırladı. Sıralama ve okundu davranışının birleşiminde UX-01 doğrulandı                                    |
| Analiz ve çalışma geçmişi   | Boş/dolu rutin analizi, plan analizi, çalışma kayıtları, dar/yatay ekran                                                          | Veri olmayan durumlar sayı uydurmuyor; incelenen ekranlarda taşma ve JavaScript hatası yok. Bütün analitik hesapların bağımsız matematiksel denetimi yapılmadı            |
| Ayarlar                     | Profil, görünüm, destekler, saat/çalışma günü, bildirim/ses, hesap, gizlilik                                                      | Yedi bölüm iki hesap durumunda açıldı. Ayarlar gezinmesi ve profil adı takip testlerinde geçti. Gerçek fotoğraf yükleme sağlayıcısı kullanılmadı                          |
| Rehber ve yasal sayfalar    | Rehber arama/bağlantılar; iletişim, gizlilik, aydınlatma, çerezler ve koşullar                                                    | Sayfalar erişilebilir. Rehber ürünle yer yer çelişiyor: UX-04. Hukuki uygunluk görüşü veya mevzuat denetimi yapılmadı                                                     |

## UX-01 — Yeni bildirim ilk sayfada görünmeden okunmuş olabiliyor

**Öncelik: P2.** Bildirim listesinin sırası, bildirimin kullanıcıya hazır olduğu zamana göre değil, kaydın `CreatedAt` değerine göre belirleniyor. Önceden kurulmuş bir hatırlatma bugün hazır olsa bile daha sonra oluşturulmuş eski bildirimlerin arkasında kalabiliyor. Panel açılışındaki toplu okundu işlemi ise ilk sayfa dışındakileri de kapsıyor.

Tekrar senaryosunda, 26 dünkü bildirimin yanında daha eski tarihte kurulup bugün hazır olan bir bildirim kullanıldı. Veriler yalnız geçici veritabanına, tutarlı oluşturulma/olay zamanlarıyla eklendi; bu senaryo dış push teslimi testi değildir.

1. İlk 25 kayıtta bugünkü bildirim yoktu; ikinci sayfada vardı.
2. Mobil panel açıldı. Bugünkü bildirim arayüzde görünmedi.
3. Aynı kaydın `readAt` alanı doldu; açılmadan önce boştu.

**Etki:** Kullanıcı zildeki işareti açıp yeni hatırlatmasını göremeyebilir; yeniden açtığında bu kayıt artık okunmamış olarak da ayrışmaz.

**Düzeltme yönü:** Sıralama ve tarih gruplaması için kullanıcıya görünür tek zaman anlamı seçilmeli; ilk sayfada yeni hazır olan bildirimler bulunmalı. Sayfalama sunucuda bu sıraya göre yapılmalı. Okundu kapsamı ayrıca ürün kararı olarak ele alınmalı; mevcut davranışı değiştirmeden önce görünmeyen kayıt senaryosu kabul testiyle korunmalı.

Kaynaklar: [NotificationStore.cs](../../API/src/Adhd.Infrastructure/Notifications/NotificationStore.cs), [panel.tsx](../../UI/src/features/notifications/panel.tsx), [read-on-open.ts](../../UI/src/features/notifications/read-on-open.ts).

[Mobil ekran kanıtı](kanitlar-2026-11-21/bildirim-sirasi-mobil.png).

## UX-02 — Enter, kişiselleştirilmiş hatırlatma zamanını izlemiyor

**Öncelik: P2.** Hızlı hatırlatmanın ilk kısayolu 45 dakika olarak değiştirilip başlık yazıldı. Enter'a basınca kayıt yaklaşık 10 dakika sonrasına açıldı. Kod, kişiselleştirilmiş kısayollardan bağımsız olarak sabit `reminderAfter(10, zone)` çağırıyor. Dakikaya yukarı yuvarlama nedeniyle ölçüm yaklaşık 10,29 dakikaydı.

**Etki:** Klavyeyi kullanan kişi, ekranda öne çıkan zaman ile kaydedilen zamanın farklı olduğunu fark etmeyebilir. Enter'ın özel olarak 10 dakika anlamına geldiğini açıklayan görünür bir ipucu yok.

**Düzeltme yönü:** Enter açıkça seçili bir zamanı kullanmalı veya kayıt öncesinde kullanılacak zamanı görünür biçimde anlatmalı. Kısayolların sırası/değeri değiştirildiğinde ve liste boşaltıldığında klavye davranışı ayrıca doğrulanmalı.

Kaynak: [quick-reminder.tsx](../../UI/src/features/reminders/quick-reminder.tsx). [Mobil ekran kanıtı](kanitlar-2026-11-21/hatirlatma-enter-mobil.png).

## UX-03 — Komut paletinin görev ekleme hedefi bulunmuyor

**Öncelik: P2.** Notlar'dan Ctrl+K açılıp “Bugüne görev ekle” seçildiğinde adres `/planning#plana-ekle` oldu. Sayfada `plana-ekle` kimlikli öğe yoktu; odak görev girişine geçmedi, üst çubuktaki düğmede kaldı.

**Etki:** Özellikle yoğun bir gün planında, komut görev girişine götürmüş gibi görünürken kullanıcı yazmaya başlayacağı alanı yeniden bulmak zorunda kalıyor.

**Düzeltme yönü:** Komut, mevcut görev ekleme alanını gerçek bir hedef üzerinden görünür kılıp odaklamalı veya mevcut ekleme akışını açmalı. Aynı sayfadan, başka sayfadan ve liste aşağı kaydırılmışken çalışması doğrulanmalı.

Kaynak: [command-palette.tsx](../../UI/src/components/layout/command-palette.tsx). [Ekran kanıtı](kanitlar-2026-11-21/komut-paleti-gorev-ekle.png).

## UX-04 — Kullanım rehberi güncel davranışı yanlış anlatıyor

**Öncelik: P2.** Rehber, gün planı kutusunun yalnız günlük öğeyi tamamladığını söylüyor. Mevcut UI asıl görevi de tamamlıyor; tamamlama, başka yerden yeniden açma ve tekrar tamamlama testleri bu davranışı doğruladı.

Rehber ayrıca hatırlatmayı bir göreve bağlamayı öneriyor; mevcut hatırlatma oluşturma formunda bu seçim sunulmuyor. “Ayrıntılı not ekle” ve “Bugün ekranı” gibi bazı eylem/ekran adları da mevcut adlarla aynı değil.

**Etki:** Kullanıcı bir kutunun etkisini yanlış anlayabilir veya arayüzde bulunmayan bir işlemi arayabilir.

**Düzeltme yönü:** Rehber, genel yardım sayfası ve başlangıç ipuçları mevcut davranışa göre birlikte gözden geçirilmeli. Ana görev kutusunun alt görevlere etkisi de açık anlatılmalı. Ürün davranışı değişince ilgili yardım metinlerinin aynı değişiklikte kontrol edilmesi kabul koşuluna eklenmeli.

Kaynak: [guide.tsx](../../UI/src/features/help/guide.tsx), [hatırlatma formu](../../UI/src/features/reminders/dialog.tsx).

## UX-05 — Komut paleti bütün ana bölümleri bulmuyor

**Öncelik: P3.** “Analiz” ve “Kategoriler” yazıldığında “Eşleşen bir şey yok” gösterildi. Bu bölümler yan menüde mevcut; paletin ayrı tanımlanmış sayfa listesinde yok. Çalışma kayıtları ve kullanım rehberi de bu listede bulunmuyor.

**Düzeltme yönü:** Palet ve ana gezinme aynı bölüm tanımını kullanmalı; gerekli alt sayfalar bunun üstüne eklenmeli. Türkçe adlar ve yaygın arama karşılıklarıyla kontrol edilmeli.

Kaynak: [palet sayfa listesi](../../UI/src/components/layout/command-palette.tsx), [ana gezinme](../../UI/src/components/layout/navigation.tsx). [Ekran kanıtı](kanitlar-2026-11-21/komut-paleti-analiz.png).

## UX-06 — Hiç notu olmayan hesap “Başka not yok” görüyor

**Öncelik: P3.** Yeni hesabın Notlar ekranında not bulunmadığı halde “Başka not yok” yazıyor. Boş durumda ilk notu eklemeyi anlatan içerik yerine, sanki başka bir grup zaten doluymuş gibi bir metin çıkıyor.

Kök neden, görünür sabitlenmiş not olup olmadığının yerine sabitlenmiş kategori sayısının kullanılması. Varsayılan Uyarı kategorisi, içinde not yokken de bu sayıyı etkiliyor.

**Düzeltme yönü:** İlk kullanım durumu, kategorinin tanımlı olmasına göre değil gerçekten görüntülenen/veritabanında bulunan notlara göre seçilmeli. Hiç not yoksa ilk not için açıklama ve eylem sunulmalı; sadece sabitlenmiş notlar varsa “Başka not yok” kullanılabilir.

Kaynak: [notes/page.tsx](../../UI/src/features/notes/page.tsx). [Boş ekran kanıtı](kanitlar-2026-11-21/bos-notlar-masaustu.png).

## UX-07 — Bulunamayan adres HTTP 200 dönüyor

**Öncelik: P3.** Tanımsız `/uxagent-bulunamayan-sayfa-denetimi` adresi hem test kopyasında hem canlı sitede HTTP 200 döndü. Mevcut güvenlik E2E testi aynı durumda 404 bekliyor ve iki görünümde de bu nedenle başarısız.

**Etki:** HTTP durumunu esas alan izleme ve kırık bağlantı kontrolleri, bulunamayan sayfayı başarılı yanıt olarak görebilir. Bu, özel kullanıcı içeriğinin açıldığı anlamına gelmez.

**Düzeltme yönü:** Mevcut bulunamadı tasarımı korunarak sunucu yanıtı 404 olmalı. Oturum açık/kapalı, doğrudan açma ve istemci içi gezinme ayrı kontrol edilmeli.

Kaynak: [tanımsız adres sayfası](../../UI/src/app/%28workspace%29/%5B...unmatched%5D/page.tsx), [security.spec.ts](../../UI/tests/e2e/security.spec.ts).

## Mobil etkileşim ve erişilebilirlik

Mobil hatırlatma penceresi gerçek modal olarak açıldı. Pencerenin dışındaki üst çubuk görev düğmesinin bulunduğu konuma dokunulduğunda yalnız pencere kapandı; sayfa değişmedi ve başka pencere açılmadı. Bu, daha önce istenen arka plan tıklamasını yutma davranışını doğruluyor. Sonraki bağımsız gezinme de çalıştı. Açılış/kapanış süresi kaynakta 120 ms; geniş ekran taraması hareket azaltma tercihiyle yapıldığı için bu süreyi gerçek cihazda hissedilen animasyon performansı olarak raporlamıyorum.

Bildirim paneli masaüstü ve mobilde açıldı; Escape sonrası odak zile döndü. Dolu panelde 55 yapay kayıtla sayfalama sunuldu. Panel açıkken yapılan tam sayfa axe ölçümünde arkasında kısmen kalan bir plan menüsüne ait hedef boyutu uyarısı görüldü; panelin kendi kontrolüne ait bir kusur olarak sayılmadı.

134 temel ekranda otomatik ihlal çıkmaması, bütün erişilebilirliğin tamamlandığı anlamına gelmez. `incomplete` sonuçlarının bir kısmı dekoratif pseudo öğeler ve renk geçişleriyle ilgili. Footer marka metni açık/koyu temalarda kendi iki zemin ucu karşısında manuel ölçüldü; en düşük oran 11,8:1 oldu. Ekran okuyucuyla gerçek kullanıcı oturumu, yüksek metin ölçeği, bütün klavye sıraları ve fiziksel telefon klavyesi ayrıca ölçülmedi.

## Güvenlik, veri tutarlılığı ve işletim

Kaynak incelemesinde cookie ile yazmalar için aynı kaynak Origin ve CSRF başlığı, kullanıcıya göre veri erişimi, özel API yanıtlarında `no-store`, oturum değişince önbelleğin ayrılması ve service worker'ın özel API yanıtlarını önbelleğe almaması kontrol edildi. Seçilen testlerde hesap değişimi önceki notları temizledi; çevrimdışı yazma sessizce kuyruğa alınmadı; kayıp yanıt ve sürüm çakışması senaryoları yanlış başarıya dönüşmedi.

Canlıda oturumsuz `/api/auth/me` isteği 401 döndü. Herkese açık sayfalarda `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, referrer politikası ve CSP görüldü. Giriş/kayıt sınırı ile diğer API limitlerinin kapsamı kaynakta incelendi; canlıya yük veya saldırı testi uygulanmadı.

Bildirim zamanlayıcısı, ayrı Development iş sunucusu ile gerçek geçici veritabanında çalıştırıldı. Tarayıcı kapalıyken hatırlatma `Ready` oldu; daha sonra gerçek formdan giriş yapıldığında panelde göründü. SMTP, web push ve Firebase dış teslim sağlayıcıları bu testte kapalıydı. Bu kanıt, işletim sisteminin bildirim alanına veya kilit ekranına teslim kanıtı değildir.

## SEO ve performans

Canlıda 13 herkese açık sayfa, robots, sitemap, manifest ve ürün özeti dosyası HTTP 200 döndü. Ana sayfa metadata'sı, canonical adresi ve site kimliği kontrol edildi. Sitemap dokuz herkese açık adres içeriyordu; kişisel çalışma alanları indeksleme kapsamının dışındaydı. Google giriş yapılandırması açık olarak döndü. Google arama sonucundaki gerçek görünüm ve Search Console verileri ölçülmedi.

HTTP yanıtlarının hızlı alınması, sayfanın kullanıcı cihazında hızlı etkileşime hazır olduğunu tek başına göstermez. İlk gün sunucu belleği ve swap üzerinde belirgin baskı vardı; zaman aşımına giren model/tarayıcı çağrıları bu koşulla çakıştı. Bu nedenle bu oturumdan güvenilir bir Lighthouse performans puanı veya gerçek kullanıcı Core Web Vitals sonucu üretmedim. Yoğun hesapta sayfalama ve görünüm davranışı incelendi; kontrollü yük altında ve gerçek cihazda ayrı performans ölçümü gerekir.

## Test sonuçlarının ayrıştırılması

İlk E2E grubundaki 17 başarısızlığı tek başına 17 ürün hatası olarak saymak yanlış olur:

| Durum                         | Son doğrulama                                                                                                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| İki ayarlar testi             | Konteynerdeki build kimliği test sürecine verilince geçti                                                                                                                                                                                                     |
| Bir masaüstü profil testi     | İlk koşuda süre aşımı; takipte yaklaşık yedi saniyede geçti                                                                                                                                                                                                   |
| Sekiz public sayfa testi      | İlk koşuda sandbox çalışma zamanı indeksleme ayarı eksikti. Ayar düzeltildikten sonra bu beklenti geçti; testler bu kez footer'ın `pseudoContent` kontrast belirsizliğini kabul etmeyen yardımcıda durdu. Otomatik kontrast ihlali yok; footer ayrıca ölçüldü |
| İki geçmiş özel gün testi     | Kapalı “Geçmiş tek seferlik günler” bölümünde doğrudan öğe arıyor. Bölüm açılarak yapılan manuel düzenlemede eski yıl korundu                                                                                                                                 |
| İki masaüstü süre/tarih testi | İşlem kontrollerinden sonra axe'nin `pseudoContent` belirsizliğinde yardımcı doğrulama duruyor; gerçek kontrast ihlali raporu değil. Belirsiz hedeflerin manuel denetimi ve test yardımcısının buna uygun güncellenmesi gerekir                               |
| İki HTTP güvenlik testi       | Gerçek 200/404 uyuşmazlığı: UX-07                                                                                                                                                                                                                             |

Takipte 18 senaryonun altısı geçti, 12'si yukarıdaki test yardımcıları/kapalı bölüm beklentileri nedeniyle başarısız kaldı. İki HTTP 404 başarısızlığı bu takip seçkisine alınmadı; canlı HTTP isteğiyle ayrıca doğrulandı. Testlerin özgün ürün dosyaları veya beklentileri bu incelemede değiştirilmedi.

Test bakımı için ayrı iş açılmalı: eski seçiciler, pseudo öğelerin manuel kontrast incelemesi ve konteyner build kimliği/runtime metadata aktarımı. Sadece başarısız testleri yeşile çevirmek için axe kontrolünün kaldırılması uygun değildir.

## UXAgent kullanımının sınırı

Önceki dar incelemede görev tamamlama senaryosu iki görünümde tamamlanmıştı. Bu geniş incelemede not oluşturma ve mobil projeye görev ekleme senaryoları eklendi. Not senaryosu beş tarayıcı eyleminden sonra, proje senaryosu ilk eylemden önce Codex sağlayıcısının 180 saniyelik çağrı süresine takıldı. Bunlar ürün başarısızlığı olarak değerlendirilmedi ve başarı yüzdesine katılmadı.

Geniş ekran envanteri, tekrar senaryoları ve kayıt doğrulamaları gerçek Chromium/Playwright ile tamamlandı. Chrome DevTools MCP profil kilidi, Playwright MCP ise root altında Chromium sandbox hatası verdiği için çalışan yerel tarayıcı yolu kullanıldı. Gerçek upstream UXAgent kodu korunuyor; [kurulum ve kapsam](../../UI/tools/uxagent/README.md) mevcut adaptör farklarını anlatıyor.

Bu çalışma simülasyon ve uzman incelemesidir. İnsan katılımcı araştırması, SUS skoru, her tarayıcıda kabul testi veya fiziksel Android/iPhone testi olarak sunulmaz.

## Uygulama sırası ve kabul ölçütleri

1. **Bildirim görünürlüğü:** Önceden kurulmuş, bugün hazır olan kayıt ilk sayfada bulunmalı. 25'ten fazla kayıt, aynı zamanlı kayıtlar, erteleme ve sessiz saat sonrası toplu hazırlama birlikte doğrulanmalı.
2. **Hatırlatma klavyesi:** Enter'ın zamanı kullanıcıya açık olmalı; özelleştirilmiş, sırası değiştirilmiş ve boş kısayol listeleriyle aynı anlam korunmalı.
3. **Komut paleti:** Görev ekleme gerçek girişe odaklanmalı; Analiz/Kategoriler dahil ana bölümler bulunmalı. Palet ile gezinme listelerinin ayrışması önlenmeli.
4. **Rehber ve ilk kullanım metinleri:** Görev/alt görev tamamlaması güncel anlatılmalı; olmayan görev bağlama adımı çıkarılmalı; boş Notlar ekranı doğru ilk eylemi göstermeli.
5. **HTTP 404 ve test bakımı:** Bulunamayan adres 404 dönmeli; mevcut tasarım korunmalı. Ardından ilgili E2E yardımcıları güncellenip hem masaüstü hem mobil kabul grubu gerçekten yeşil olmalı.

Bu sıra mevcut görsel tasarımın yeniden yapılmasını gerektirmiyor. Öncelik, aynı kullanıcının gördüğü metin, bastığı kontrol ve sunucuda oluşan sonucun aynı anlamı taşıması.
