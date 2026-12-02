import Link from "next/link";
import { PublicFrame } from "../../components/layout/public-frame";
import styles from "../../components/layout/public-frame.module.css";
import { featureSummaryRows } from "../../features/landing/public-content";
import { breadcrumbData, publicMetadata, webPageData } from "../../lib/seo";

const pageDescription =
  "Navortal özellikleri: alt görevli görev ağacı, saatli ve saatsiz gün planı, Pomodoro sayacı, rutinler, takvim, notlar, Eisenhower matrisi ve çalışma analizi.";

export const metadata = publicMetadata(
  "/features",
  "Özellikler — Görev Ağacı, Gün Planlama ve Pomodoro",
  pageDescription,
);

export default function PublicPage() {
  const pageJsonLd = webPageData("/features", "Navortal Özellikleri", pageDescription);
  const crumbsJsonLd = breadcrumbData([
    { name: "Ana sayfa", path: "/" },
    { name: "Özellikler", path: "/features" },
  ]);
  return (
    <PublicFrame
      title="Özellikler"
      intro="Navortal’da yapılacak iş, o iş için ayrılan plan ve gerçekten çalışılan süre ayrı ayrı tutulur. Ücretsiz, reklamsız ve Türkçe çalışma alanında ihtiyacın olan araçları kendi hızında kullanırsın."
    >
      {pageJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: pageJsonLd }} />}
      {crumbsJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbsJsonLd }} />}
      <section>
        <h2>Görevleri küçük adımlara ayır</h2>
        <p>
          Başlıkla hızla görev oluştur, büyük işleri istediğin derinlikte alt görevlere böl. Açıklama, süre tahmini,
          öncelik, efor düzeyi, ön koşul, proje, kategori ve havuz bağlarını hazır oldukça ekle.
        </p>
        <ul>
          <li>Alt görevlerin süre tahminleri üst görevde otomatik toplanır.</li>
          <li>Tahmin eklenmeyen süre sıfır kabul edilmez; eksik alan görünür kalır.</li>
          <li>Sürükleyerek veya klavye kısayollarıyla görev sırasını ve hiyerarşisini düzenleyebilirsin.</li>
        </ul>
      </section>
      <section>
        <h2>Gününü gerçekçi biçimde planla</h2>
        <p>
          Gün Planlama ekranında saatli zaman bloklarını ve saatsiz plan öğelerini birlikte yönet. Günün kalan
          kapasitesiyle planının kalan süresini yan yana gör.
        </p>
        <ul>
          <li>
            <strong>Otomatik planlama önerisi:</strong> Çalışma saatlerini belirlediğinde öneriyi önce ve sonra
            karşılaştırmasıyla incelersin; sabit bloklar korunur, güne sığmayan işler gizlenmez ve uygulama kararını sen
            verirsin.
          </li>
          <li>
            <strong>Tek görev ve sakin görünüm:</strong> Kalabalık bir listede bunaldığında Tek görev görünümüne geçip
            yalnızca sıradaki adıma odaklanabilirsin.
          </li>
          <li>
            <strong>Esnek yeniden planlama:</strong> Gün ortasında akış değiştiğinde bitmeyen işi başka güne veya havuza
            taşıyabilirsin; önceki çalışma kayıtların silinmez.
          </li>
        </ul>
      </section>
      <section>
        <h2>Çalışmaya başla, ara ver, geri dön</h2>
        <p>
          Planlı veya plansız herhangi bir göreve bağlı gerçek çalışma kaydı başlat. Pomodoro odak ve mola sürelerini
          tercihlerine göre kullan; istediğin zaman duraklat ve geri dönünce devam et.
        </p>
        <p>
          Sayaç sayfalar arasında seninle taşınır. Sayaç bitmesi görevi tamamlamaz. Tarayıcıyı kapatman da açık
          çalışmayı bitirmez; geri döndüğünde oturumu kontrol edip kapatabilir veya süreyi düzeltebilirsin.
        </p>
      </section>
      <section>
        <h2>Takvim, rutinler ve hatırlatmalar</h2>
        <p>
          Aylık ve haftalık takvimde gün planlarını, tamamlanan işleri ve doğum günü gibi özel günleri tek bakışta gör.
          Tekrar eden alışkanlıkları ve düzenli işleri Rutinler bölümünde bir kez kur; zamanı geldikçe gün planına
          otomatik gelsin.
        </p>
        <p>
          Hatırlatmaları uygulama içinde takip edebilir, istersen tarayıcı ve PWA bildirimlerini açabilirsin. Tarayıcı
          bildirimi cihazın desteğine ve iznine bağlıdır; koşullar için <Link href="/help">Kullanım yardımı</Link>{" "}
          sayfasını incele.
        </p>
      </section>
      <section>
        <h2>Notlar, projeler, havuz ve Eisenhower matrisi</h2>
        <ul>
          <li>
            <strong>Projeler:</strong> Bitişi olan uzun soluklu işleri tek hedefte topla, açık iş sayısını ve ilerlemeyi
            izle.
          </li>
          <li>
            <strong>Havuz ve Kategoriler:</strong> Henüz günü belli olmayan fikirleri havuzda beklet; görevleri ve
            notları renkli kategorilerle grupla.
          </li>
          <li>
            <strong>Notlar:</strong> Aklındakini hızla yaz, kısa veya ayrıntılı notlar oluştur, istersen doğrudan bir
            göreve bağla.
          </li>
          <li>
            <strong>Eisenhower Matrisi:</strong> Aciliyet ve önem ekseninde hangi işe önce başlayacağını gör.
          </li>
        </ul>
      </section>
      <section>
        <h2>Günün gerçeğini gör</h2>
        <p>
          Gerçek çalışma analizinde harcanan süreyi; plan analizinde ilk planı, güncel planı ve gerçekleşeni
          karşılaştır. Rutin analizinde haftalık tutarlılığını takip et. Eksik verinin ve oranların kapsamı açıkça
          gösterilir. Tahmin önerisi tahminini kendiliğinden değiştirmez.
        </p>
      </section>
      <section>
        <h2>Özet: İhtiyacına göre hangi araç ne yapar?</h2>
        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                <th scope="col">İhtiyaç</th>
                <th scope="col">Navortal’daki araç</th>
                <th scope="col">Temel kural</th>
              </tr>
            </thead>
            <tbody>
              {featureSummaryRows.map(row => (
                <tr key={row.need}>
                  <td>{row.need}</td>
                  <td>{row.tool}</td>
                  <td>{row.rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2>Sonraki adımlar</h2>
        <ul className={styles.relatedLinks}>
          <li>
            <Link href="/how-it-works">Nasıl çalışır? (5 adımda akış)</Link>
          </li>
          <li>
            <Link href="/help">Kullanım yardımı ve sık sorulan sorular</Link>
          </li>
          <li>
            <Link href="/privacy">Gizlilik ve veri ilkeleri</Link>
          </li>
          <li>
            <Link href="/register">Ücretsiz hesap oluştur</Link>
          </li>
        </ul>
      </section>
    </PublicFrame>
  );
}
