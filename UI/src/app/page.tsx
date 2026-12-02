import Link from "next/link";
import { Suspense } from "react";
import { PublicFrame } from "../components/layout/public-frame";
import { faqData, publicMetadata, siteDescription, structuredData, websiteData } from "../lib/seo";
import { homeCapabilities, homeFaq } from "../features/landing/public-content";
import { ProductPreview } from "../features/landing/product-preview";
import styles from "../features/landing/landing.module.css";

const description = siteDescription;
export const metadata = publicMetadata("/", "Navortal", description);
export default function HomePage() {
  const data = structuredData(description);
  const website = websiteData();
  const faq = faqData("/", homeFaq);
  return (
    <PublicFrame
      landing
      title="Zihnin dağınık olabilir, planın dağınık olmasın."
      intro="Büyük işleri küçük, yapılabilir adımlara böl. Gününe gerçekçi bir yer aç ve dikkatini yalnızca sıradaki adıma ver."
      heroActions={
        <div className={styles.heroActions}>
          <Link className="button primary" href="/register">
            Ücretsiz başla
          </Link>
          <Link className={styles.secondaryAction} href="/how-it-works">
            Nasıl çalışır?
          </Link>
        </div>
      }
    >
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: data }} />}
      {website && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: website }} />}
      {faq && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faq }} />}
      {/* Sayfa kaydıkça güneş yayda ilerler. Yalnız CSS; ek JavaScript yok. */}
      <div className={styles.sky} aria-hidden="true">
        <div>
          <i />
          <i />
          <i />
          <i />
          <span className={styles.sunPath}>
            <b />
          </span>
        </div>
      </div>
      <section className={styles.previewSection} aria-label="Uygulama önizlemesi">
        {/* Önizleme modülü ön çizimde bekleyebilir. Aynı boydaki kendi Suspense alanında kalsın, kök yükleniyor başlığı HTML'e girmesin. */}
        <Suspense fallback={<div className={styles.previewFallback} aria-hidden="true" />}>
          <ProductPreview />
        </Suspense>
      </section>
      <section className={styles.workflow} aria-labelledby="workflow-title">
        <h2 id="workflow-title">Görevden güne, üç adımda</h2>
        <ol className={styles.steps}>
          <li>
            <h3>Görevini ekle</h3>
            <p>Büyük işleri alt görevlere böl, ilerlemeyi takip et.</p>
            <div className={styles.stepBox} aria-hidden="true">
              <span className={styles.stepHead}>
                <strong>Tez bölüm 4</strong>
                <span>1/2</span>
                <i />
              </span>
              <s>Kaynakları topla</s>
              <span className={styles.stepChild}>Tabloları hazırla</span>
            </div>
          </li>
          <li>
            <h3>Gününe yerleştir</h3>
            <p>Saat ver ya da saatsiz bırak. Plan güne sığmıyorsa görürsün.</p>
            <div className={styles.stepBox} aria-hidden="true">
              <span className={styles.stepRow}>
                Tabloları hazırla<span>14:00</span>
              </span>
              <span className={styles.stepRow}>
                Dişçiyi ara<span>5 dk</span>
              </span>
              <span className={styles.stepRow}>
                Mutfağı topla<span>25 dk</span>
              </span>
            </div>
          </li>
          <li>
            <h3>Çalış ve takip et</h3>
            <p>Sayaç sayfalar arasında seninle gelir, gerçek süre kaydedilir.</p>
            <div className={styles.stepBox} aria-hidden="true">
              <span className={styles.stepTimer}>
                <i />
                Çalışılıyor
                <strong>24:12</strong>
                <span>Duraklat</span>
              </span>
            </div>
          </li>
        </ol>
      </section>
      <section className={styles.overview} aria-labelledby="overview-title">
        <div className={styles.sectionIntro}>
          <h2 id="overview-title">Navortal nedir?</h2>
          <p>
            Navortal; görevlerini küçük adımlara bölmene, gününü gerçekçi biçimde planlamana ve gerçek çalışmanı takip
            etmene yardım eden ücretsiz, reklamsız ve Türkçe bir kişisel planlama uygulamasıdır.
          </p>
          <p>
            İşlerini, projelerini veya günlük rutinlerini sade bir çalışma alanında düzenlemek isteyen herkes için;
            özellikle odaklanmanın ve nereden başlayacağını seçmenin zorlaştığı günlerde zihinsel yükü azaltacak biçimde
            tasarlanmıştır. Doğrudan tarayıcıda çalışır, telefona veya bilgisayara uygulama (PWA) olarak eklenebilir.
            Bir planlama aracıdır; tıbbi tanı veya tedavi hizmeti sunmaz.
          </p>
        </div>
        <ul className={styles.overviewGrid}>
          {homeCapabilities.map(item => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
        <p className={styles.overviewLinks}>
          <Link href="/features">Tüm özellikleri incele</Link>
          <Link href="/how-it-works">Kullanım akışını gör</Link>
          <Link href="/help">Kullanım yardımını aç</Link>
        </p>
      </section>
      <section className={styles.faq} aria-labelledby="faq-title">
        <div className={styles.sectionIntro}>
          <h2 id="faq-title">Sık sorulan sorular</h2>
        </div>
        <div className={styles.faqList}>
          {homeFaq.map(item => (
            <article key={item.question} className={styles.faqItem}>
              <h3>{item.question}</h3>
              <p>{item.answer}</p>
            </article>
          ))}
        </div>
        <p className={styles.faqMore}>
          <Link href="/help">Diğer sorular için kullanım yardımını incele</Link>
        </p>
      </section>
      <section className={styles.closing} aria-labelledby="closing-title">
        <h2 id="closing-title">Bugünün planını birkaç dakikada kur.</h2>
        <Link className="button primary" href="/register">
          Ücretsiz başla
        </Link>
      </section>
    </PublicFrame>
  );
}
