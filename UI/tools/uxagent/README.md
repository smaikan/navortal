# Navortal için UXAgent

[UXAgent](https://github.com/neuhai/UXAgent), tarayıcıda kullanıcı senaryoları deneyen bir araştırma aracıdır. Bu kurulum, LLM çağrılarını yerel **Codex CLI / ChatGPT oturumu** üzerinden yürütür. Ayrı OpenAI veya Anthropic API anahtarı kullanmaz; Codex abonelik limitlerini tüketir. Mevcut API anahtarıyla giriş tespit edilirse çalışmayı reddeder.

## Kurulum

Repo kökünden, Linux x86_64 ve Python 3.12 ile:

```bash
python3 UI/tools/uxagent/setup.py
codex login status
```

Codex kurulu ve ChatGPT ile giriş yapılmış olmalı. Oturum yoksa standart `codex login` akışını tamamla. Parolaları veya `auth.json` içeriğini paylaşma.

Kurulum `UI/.local/uxagent/` içinde tutulur; Navortal'ın Python, Node veya canlı Docker servislerinin bağımlılıklarını değiştirmez. Upstream sürümü `4d3b1f1c1fef93c5e2ea7d104153ea164ba1acbd`, ek yerel embedding bağımlılığı `fastembed==0.9.1` olarak sabitlenmiştir. Embedding modeli ilk kullanımda indirilir ve CPU üzerinde çalışır.

## Çalıştırma

Önce Navortal'ın mevcut üretim imajlarıyla ayrı bir test kopyası aç:

```bash
python3 UI/tools/uxagent/sandbox.py start
UI/.local/uxagent/upstream/.venv/bin/python UI/tools/uxagent/run.py --viewport desktop
UI/.local/uxagent/upstream/.venv/bin/python UI/tools/uxagent/run.py --viewport mobile
python3 UI/tools/uxagent/sandbox.py stop
```

Sandbox `navortal-api:latest`, `navortal-ui:latest`, `navortal-migrate:latest` ve `postgres:18.6` imajlarını kullanır. UI `127.0.0.1:3115`, test API'si `127.0.0.1:5195`, yoğun test hesabı hazırlığı için yardımcı API `127.0.0.1:5196` üzerinde açılır. Yalnız yardımcı API'nin giriş sınırı yükseltilir; bu ayar canlıya uygulanmaz. UI'nin herkese açık site adresi ve indeksleme ayarları çalışma zamanında da verilir. Veritabanı geçicidir; canlı veritabanına bağlanmaz. `stop` yalnız bu aracın sahiplik etiketini taşıyan konteynerleri ve ağı kaldırır. Başlatma yarıda kalırsa önce `stop`, sonra `start` çalıştır.

Her koşu kendi test hesabını oluşturur. Giriş, model çalışmadan önce gerçek formdan açılır; parola modele gönderilmez. Senaryo, gün planındaki **Sunumu hazırla** görevini bitirip Görevler ekranının **Tamamlananlar** bölümünde bulmaktır. Sonuç hem sunucudaki görev durumuyla hem arayüzdeki görünürlükle kontrol edilir. Diğer sitelere giden tarayıcı istekleri engellenir.

Varsayılan sınır: koşu başına 6 tarayıcı eylemi, en fazla 38 Codex çağrısı ve çağrı başına 180 saniye. `--max-steps`, `--max-calls` ve `--chromium` ile değiştirilebilir. Kurulu tarayıcının varsayılan yolu sunucuya özeldir; başka makinede `--chromium /tam/yol/chrome` ver.

Ek ajan senaryoları `--scenario note|project|reminder|routine` ile seçilir. Örneğin:

```bash
UI/.local/uxagent/upstream/.venv/bin/python UI/tools/uxagent/run.py --scenario project --viewport mobile --max-steps 12 --max-calls 80
```

Başarı yalnız ajanın beyanıyla kabul edilmez; ilgili API kaydı da doğrulanır. Model çağrısının süre sınırına takılması bir ürün kullanılabilirlik hatası sayılmaz.

## Bütün ekranların taranması

```bash
python3 UI/tools/uxagent/sandbox.py start
UI/.local/uxagent/upstream/.venv/bin/python UI/tools/uxagent/audit.py --output UI/.local/uxagent/full-audit-yeni
python3 UI/tools/uxagent/sandbox.py stop
```

Bu tarayıcı denetimi LLM çağırmaz. Boş hesap ve 1.250'den fazla görev, 60 not, 30 hatırlatma, özel günler, rutinler, sınıflandırmalar ve çalışma kayıtları içeren ayrı bir yapay hesap hazırlar. 13 herkese açık sayfayı, 18 çalışma alanı adresini, yedi ayar bölümünü ve dört ayrıntı görünümünü tarar. Planlı kapsam 134 ekran durumudur: masaüstünde açık tema, mobilde koyu tema. Her tema ve cihaz birleşiminin tüm varyasyonlarını kapsamaz.

Çıktıdaki `screens/`, `screenshots/` ve `summary.json` gerçek tarayıcı sonuçlarını içerir. Axe ihlalleri ile elle incelenmesi gereken `incomplete` sonuçları ayrı tutulur. Yatay taşma, hata mesajları ve HTTP hataları da kaydedilir. Animasyon kaynaklı ölçüm kararsızlığını azaltmak için bu taramada hareket azaltma tercihi açıktır; normal açılış animasyonunun testi ayrı yapılmalıdır.

Önceki taramanın kaldığı yerden devam etmek aynı `--output` ile mümkündür. Veritabanı konteyneri veya imajlar değişirse yeni bir çıktı dizini gerekir; eski kanıtlar yeni ortama aitmiş gibi kullanılmaz. `fixtures.json` yapay hesapların kimlik bilgilerini içerir ve yalnız özel yerel çıktı dizininde tutulur; paylaşma veya git'e ekleme.

## Çıktılar ve kapsam

`UI/.local/uxagent/runs/<tarih>-<görünüm>/` altında:

- `result.json`: doğrulanmış hedef sonucu, eylem sayısı, limitler, imaj kimlikleri ve araç hataları.
- `actions.json`, `observations/`, `screenshots/`: gerçek tarayıcı eylemleri ve kanıtlar.
- `api_trace/`, `provider/`, `provider-usage.jsonl`: UXAgent fazları ve Codex çağrı izleri.
- `report.json`: yalnız koşuda gözlenen verilere dayanan Türkçe yorum; doğrulanmış sonuç için `result.json` esas alınır.

Upstream `Agent`, DOM ayrıştırıcısı, eylem yürütücüsü ve bellek sistemi kullanılır. Sağlayıcı sınırı süreç içinde değiştirilir; upstream kaynakları değiştirilmez. Sürekli arka plan düşünme döngüsü yerine ilk adımda bir sınırlı `reflect → wonder → memory.update` geçişi yapılır. Vektör belleği OpenAI embedding API'si yerine yerel `BAAI/bge-small-en-v1.5` ile çalışır. Dolayısıyla bu yapı upstream araştırma deneyinin birebir tekrarı değildir.

Upstream'in `small` ve `large` model tercihleri bu adaptörde Codex CLI'nin varsayılan modelinde çalışır. Kullanıcıya ait Codex yapılandırması bu yardımcı süreçlere yüklenmez; sonuçlar upstream'in model kıyaslaması sayılmaz.

Ayrıştırıcının koşuya özel kopyası, checkbox/radio için statik `checked` niteliği yerine canlı DOM `checked` özelliğini serileştirir. Aksi halde React'in ekranda işaretlediği bir kutu model girdisinde boş görünebilir. Bu uyarlama yalnız ayrıştırıcının DOM'dan ayırdığı kopyaya uygulanır; uygulamanın giriş durumuna dokunmaz.

Sonuçlar simüle edilmiş kullanıcı gözlemleridir; gerçek kullanıcı araştırması, tüm projenin UX denetimi veya insan katılımcılarla ölçülmüş SUS puanı sayılmaz. Ürün arayüzünü otomatik değiştirmez, commit/push veya canlıya alma yapmaz.

## Doğrulama

```bash
python3 -m unittest discover -s UI/tools/uxagent -p 'test_*.py' -v
```

OpenAI'nin [kimlik doğrulama](https://learn.chatgpt.com/docs/auth) ve [yerel Codex entegrasyonu](https://learn.chatgpt.com/docs/app-server) belgeleri abonelik ve API anahtarı kullanımını ayrı açıklar. Bu araç kendi sunucunda yerel bir UX araştırma yardımcısıdır; başkalarına sunulan bir LLM hizmeti değildir.
