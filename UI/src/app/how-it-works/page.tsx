import Link from "next/link";
import { PublicFrame } from "../../components/layout/public-frame";
import styles from "../../components/layout/public-frame.module.css";
import { howToSteps } from "../../features/landing/public-content";
import { breadcrumbData, howToData, publicMetadata, webPageData } from "../../lib/seo";

const pageDescription =
  "Navortal nasıl kullanılır? Görev oluştur, büyük işleri küçük adımlara böl, gününü planla, çalışma sayacını başlat ve plan ile gerçeği karşılaştır.";

export const metadata = publicMetadata(
  "/how-it-works",
  "Nasıl çalışır? — İlk Görevden Gün Sonu Analizine",
  pageDescription,
);

export default function PublicPage() {
  const pageJsonLd = webPageData("/how-it-works", "Navortal Nasıl Çalışır?", pageDescription);
  const crumbsJsonLd = breadcrumbData([
    { name: "Ana sayfa", path: "/" },
    { name: "Nasıl çalışır?", path: "/how-it-works" },
  ]);
  const guideJsonLd = howToData(
    "/how-it-works",
    "Navortal ile ilk görevden gün sonu değerlendirmesine gün planlama",
    pageDescription,
    howToSteps,
  );
  return (
    <PublicFrame
      title="Nasıl çalışır?"
      intro="Bütün ayarları bitirmen gerekmez. Tek bir küçük görevle başlayıp gününü kendi ritmine göre kurabilirsin."
    >
      {pageJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: pageJsonLd }} />}
      {crumbsJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbsJsonLd }} />}
      {guideJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: guideJsonLd }} />}
      <section>
        <h2>İlk görevden gün sonuna</h2>
        <ol>
          {howToSteps.map(step => (
            <li key={step.name}>
              <strong>{step.name}.</strong> {step.text}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2>Görev, gün planı ve gerçek çalışma neden ayrı tutulur?</h2>
        <p>
          Pek çok planlama aracında bir işi başka güne taşımak ya geçmişi bozar ya da yapılan çalışmayı görünmez kılar.
          Navortal’da görev tanımı, güne koyduğun plan ve kaydettiğin çalışma süresi birbirinden ayrı saklanır.
        </p>
        <p>
          Böylece bir işi bugün yarım bırakıp yarına alsan bile bugün harcadığın süre gerçek çalışma kaydında doğru
          kalır; geçmiş günlerin analizi geriye dönük olarak değişmez.
        </p>
      </section>
      <section>
        <h2>Gün ortasında planın bozulursa ne yapabilirsin?</h2>
        <ul>
          <li>Saatli bir bloğu saatini kaldırarak saatsiz listeye çekebilir veya başka bir güne erteleyebilirsin.</li>
          <li>
            Liste gözünü yorduğunda <strong>Tek görev</strong> görünümüne geçip yalnızca sıradaki adımı ekranda
            bırakabilirsin.
          </li>
          <li>
            Otomatik planlama önerisini yeniden çalıştırıp kalan çalışma saatlerine neyin sığdığını onaylamadan önce
            görebilirsin.
          </li>
        </ul>
      </section>
      <section>
        <h2>Bir yerde takılırsan</h2>
        <p>
          <Link href="/help">Giriş, çalışma kaydı, planlama ve bildirimler için kullanım yardımını aç.</Link>
        </p>
        <ul className={styles.relatedLinks}>
          <li>
            <Link href="/features">Tüm özellikleri incele</Link>
          </li>
          <li>
            <Link href="/register">Ücretsiz hesap oluştur</Link>
          </li>
        </ul>
      </section>
    </PublicFrame>
  );
}
