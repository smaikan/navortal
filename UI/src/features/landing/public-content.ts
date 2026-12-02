import type { FaqItem, HowToStepItem } from "../../lib/seo";

export const homeCapabilities = [
  {
    title: "Görev ağacı ve süre tahminleri",
    text: "Büyük işleri alt görevlere böl; öncelik, efor ve ön koşul ekle. Tahmini girilmeyen işler sıfır sayılmaz, eksik alan açıkça görünür.",
  },
  {
    title: "Saatli ve saatsiz gün planı",
    text: "Gününe sabit zaman blokları veya saatsiz görevler ekle. Otomatik planlama önerisini inceleyip onayla; sığmayan işler gizlenmez.",
  },
  {
    title: "Çalışma sayacı ve Pomodoro",
    text: "Göreve bağlı çalışma oturumu başlat, odak ve mola ritmini seç. Sayaç sayfalar arasında seninle kalır; süre dolması görevi kendiliğinden kapatmaz.",
  },
  {
    title: "Takvim, rutinler ve hatırlatmalar",
    text: "Tekrar eden işleri bir kez kur, aylık takvimde özel günlerle birlikte gör. Uygulama içi ve isteğe bağlı tarayıcı bildirimleriyle takip et.",
  },
  {
    title: "Notlar, projeler, havuz ve matris",
    text: "Bitişi olan işleri projelerde, bekleyen fikirleri havuzda, aklındakileri kategorili notlarda tut. Eisenhower matrisiyle öncelikleri netleştir.",
  },
  {
    title: "Plan ve gerçek çalışma analizi",
    text: "İlk planını, güncel planını ve gerçekten harcadığın süreyi karşılaştır. Tek görev görünümü ve sakin modla yalnızca sıradaki adıma odaklan.",
  },
] as const;

export const homeFaq: readonly FaqItem[] = [
  {
    question: "Navortal ücretsiz mi, reklam veya abonelik var mı?",
    answer:
      "Evet, Navortal tamamen ücretsizdir. Ücretli plan, abonelik, ödeme veya reklam yoktur; tüm görev, planlama, sayaç ve analiz özellikleri herkes için açıktır.",
  },
  {
    question: "Navortal’ı telefonda veya bilgisayarda uygulama gibi kullanabilir miyim?",
    answer:
      "Evet. Navortal doğrudan web tarayıcısında çalışır ve destekleyen telefon veya bilgisayar tarayıcılarında ana ekrana uygulama (PWA) olarak eklenebilir.",
  },
  {
    question: "Navortal kimler için uygundur?",
    answer:
      "Günlük işlerini, projelerini, rutinlerini ve zamanını sade bir çalışma alanında toplamak isteyen herkes kullanabilir. Büyük işleri küçük adımlara bölmek, dikkat dağınıklığında sıradaki adımı görmek ve günün gerçek kapasitesini bilmek için tasarlanmıştır.",
  },
  {
    question: "Sayaç bittiğinde veya tarayıcıyı kapattığımda görevim tamamlanır mı?",
    answer:
      "Hayır. Çalışma sayacı yalnızca harcadığın süreyi takip eder; görevi tamamlamak ayrı bir karardır. Tarayıcıyı kapatmak da devam eden çalışma oturumunu kendiliğinden sonlandırmaz.",
  },
  {
    question: "Verilerim nasıl korunur ve hesabımı silebilir miyim?",
    answer:
      "Uygulama kodunda reklam çerezi veya üçüncü taraf ziyaretçi takibi bulunmaz; uygulama sunucusu ve veritabanı Türkiye’de barındırılır. Hesabını ve tüm kayıtlarını istediğin zaman Ayarlar › Hesap bölümünden kalıcı olarak silebilirsin.",
  },
];

export const howToSteps: readonly HowToStepItem[] = [
  {
    name: "Hesabını oluştur",
    text: "E-posta ve en az 6 karakter parola ile veya Google hesabınla giriş yap. Çalışma alanın sana aittir; örnek görevler kendiliğinden eklenmez.",
  },
  {
    name: "Bir görev yaz ve gerekirse böl",
    text: "Görevler bölümünde başlık gir. Büyük görünen işleri alt adımlara böl; süre tahminini, önceliği, eforu, projeyi veya havuzu hazır olduğunda ekle.",
  },
  {
    name: "Bugün için karar ver",
    text: "Görevi Gün Planlama ekranına saatli ya da saatsiz olarak ekle. Otomatik planlama kullanacaksan önce Ayarlar’dan çalışma saatlerini belirle; öneriyi inceleyip onaylarsın, sığmayan işler görünür kalır.",
  },
  {
    name: "Çalışmayı başlat ve odaklan",
    text: "Planlı veya plansız görevin üzerinde çalışma sayacını ya da Pomodoro oturumunu başlat. İstersen Tek görev görünümüne geç; ara vermek için duraklat, geri dönünce devam et. Oturumu bitirmek ve görevi tamamlamak ayrı kararlardır.",
  },
  {
    name: "Gün sonunda gözden geçir",
    text: "Analiz bölümünde gerçek süreyi, plan uyumunu ve rutin tutarlılığını incele. Bitmeyen işi başka güne yeniden planlamak önceki çalışmanı silmez.",
  },
];

export const featureSummaryRows = [
  {
    need: "Büyük işleri küçük adımlara bölme",
    tool: "Görevler ve Alt Görev Ağacı",
    rule: "Süre tahminleri alt adımlardan toplanır; eksik tahmin sıfır kabul edilmez.",
  },
  {
    need: "Günü kapasiteye göre kurma",
    tool: "Gün Planlama ve Otomatik Öneri",
    rule: "Öneri sen onaylamadan uygulanmaz; güne sığmayan işler açıkça gösterilir.",
  },
  {
    need: "Tek bir işe odaklanma",
    tool: "Tek Görev ve Sakin Görünüm",
    rule: "Listedeki diğer öğeleri gizleyip yalnızca sıradaki adımı öne çıkarır.",
  },
  {
    need: "Harcanan zamanı ölçme",
    tool: "Çalışma Sayacı ve Pomodoro",
    rule: "Sayaç bitmesi görevi tamamlamaz; tarayıcı kapanınca açık oturum kaybolmaz.",
  },
  {
    need: "Tekrar eden işleri ve tarihleri izleme",
    tool: "Rutinler ve Takvim",
    rule: "Rutinler seçtiğin güne kendisi gelir; aylık takvimde özel günlerle birlikte görünür.",
  },
  {
    need: "Öncelik ve fikirleri düzenleme",
    tool: "Eisenhower Matrisi, Projeler, Havuz ve Notlar",
    rule: "Bitişi olan işler projelerde, bekleyen fikirler havuzda, notlar renkli kategorilerde durur.",
  },
  {
    need: "Plan ile gerçeği karşılaştırma",
    tool: "Çalışma ve Plan Analizi",
    rule: "İlk plan, güncel plan ve gerçekleşen süre ayrı saklanır; tahminin kendiliğinden değişmez.",
  },
] as const;

export type HelpEntry = FaqItem & { readonly id: string };
export type HelpSection = { readonly title: string; readonly items: readonly HelpEntry[] };

export const helpSections: readonly HelpSection[] = [
  {
    title: "Genel ve kurulum",
    items: [
      {
        id: "free",
        question: "Navortal ücretsiz mi, abonelik veya reklam var mı?",
        answer:
          "Navortal ücretsiz bir kişisel planlayıcıdır. Ücretli plan, abonelik, ödeme veya reklam içermez; hesap açarak tüm özellikleri kullanabilirsin.",
      },
      {
        id: "pwa",
        question: "Telefona veya bilgisayara uygulama olarak nasıl eklenir?",
        answer:
          "Navortal web tarayıcısında çalışır ve PWA (ilerici web uygulaması) destekler. Destekleyen tarayıcılarda adres çubuğundaki kurulum seçeneğinden veya telefonda Paylaş › Ana Ekrana Ekle adımıyla uygulama gibi ekleyebilirsin.",
      },
      {
        id: "non-medical",
        question: "Navortal tıbbi veya sağlık amaçlı bir araç mı?",
        answer:
          "Hayır. Navortal yalnızca görev yönetimi, gün planlama, çalışma takibi ve notlar için hazırlanmış bir kişisel planlama aracıdır; tanı, tedavi veya sağlık kaydı hizmeti sunmaz.",
      },
      {
        id: "privacy-hosting",
        question: "Verilerim nerede saklanır, izleme veya reklam çerezi var mı?",
        answer:
          "Uygulama sunucusu ve veritabanı Türkiye’de barındırılır. Uygulama kodunda reklam çerezi veya üçüncü taraf ziyaretçi analitiği kullanılmaz; verilerin satılmaz.",
      },
    ],
  },
  {
    title: "Hesap ve giriş",
    items: [
      {
        id: "forgot-password",
        question: "Parolamı unuttum",
        answer:
          "Parola yenileme bağlantısı iste. E-posta teslimi hizmetin e-posta yapılandırmasına bağlıdır. İstek alındı mesajı e-postanın teslim edildiği anlamına gelmez.",
      },
      {
        id: "delete-account",
        question: "Hesabımı nasıl silerim?",
        answer:
          "Ayarlar › Hesap bölümünün altındaki “Hesabı sil” düğmesini kullan ve parolanla onayla. Hesabın bütün verileriyle birlikte kalıcı olarak silinir; işlem geri alınamaz. Hesabını yalnız Google ile açtıysan aynı bölümden önce bir parola oluştur.",
      },
      {
        id: "logout",
        question: "Çıkış yaptığımda ne olur?",
        answer:
          "Bu tarayıcıdaki giriş ve kişisel önbellek temizlenir. Başka cihazlardaki girişler kapanmaz. Paylaşılan bir cihaz kullanıyorsan işin bitince çıkış yap.",
      },
    ],
  },
  {
    title: "Görev ve plan",
    items: [
      {
        id: "task-not-in-plan",
        question: "Görev oluşturdum, neden gün planında yok?",
        answer:
          "Görev tanımı ve gün planı ayrı kayıtlardır. Görevi Gün Planlama ekranından ilgili güne planla. Plansız bir görevin üzerinde çalışmaya da başlayabilirsin.",
      },
      {
        id: "auto-plan",
        question: "Otomatik plan neden iş yerleştirmiyor?",
        answer:
          "Ayarlar’da çalışma saatlerini kontrol et. Süre tahmini, ön koşul, sabit blok veya kapasite eksikliği varsa önerideki nedenleri incele. Öneri, sen uygulamadan kaydedilmiş plan değildir.",
      },
      {
        id: "unknown-duration",
        question: "Süre neden bilinmiyor görünüyor?",
        answer:
          "İşin bir bölümünün tahmini eksik olabilir. Bilinmeyen süre sıfır değildir; görev ayrıntısında hangi kendi işinin veya alt adımın tahmine ihtiyaç duyduğunu kontrol et.",
      },
    ],
  },
  {
    title: "Açık çalışma ve sayaç",
    items: [
      {
        id: "timer-done",
        question: "Sayaç bitti ama görev açık kaldı",
        answer:
          "Sayaç bir süreyi takip eder; tamamlandığına sen karar verirsin. Çalışmayı bitirip görevi ayrıca tamamlayabilir veya çalışmaya devam edebilirsin.",
      },
      {
        id: "browser-closed",
        question: "Tarayıcıyı kapattım, çalışma hâlâ açık",
        answer:
          "Tarayıcıyı kapatmak oturumu bitirmez. Tekrar giriş yaptığında aktif çalışmanı kontrol et; gerekiyorsa duraklat veya bitir. Yanlış kaydedilen çalışma için düzeltme seçeneklerini kullan.",
      },
    ],
  },
];

export const allHelpFaq: readonly FaqItem[] = helpSections.flatMap(section =>
  section.items.map(({ question, answer }) => ({ question, answer })),
);
