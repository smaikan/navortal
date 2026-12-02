import Link from "next/link";
import { PublicFrame } from "../../components/layout/public-frame";
import styles from "../../components/layout/public-frame.module.css";
import { allHelpFaq, helpSections } from "../../features/landing/public-content";
import { breadcrumbData, faqData, publicMetadata, webPageData } from "../../lib/seo";

const pageDescription =
  "Navortal kullanım yardımı ve sık sorulan sorular: ücretsiz kullanım, PWA kurulumu, hesap silme, görev-plan ayrımı, çalışma sayacı ve bildirimler.";

export const metadata = publicMetadata("/help", "Kullanım yardımı — Sık Sorulan Sorular", pageDescription);

export default function PublicPage() {
  const pageJsonLd = webPageData("/help", "Navortal Kullanım Yardımı", pageDescription);
  const crumbsJsonLd = breadcrumbData([
    { name: "Ana sayfa", path: "/" },
    { name: "Kullanım yardımı", path: "/help" },
  ]);
  const faqJsonLd = faqData("/help", allHelpFaq);
  return (
    <PublicFrame title="Kullanım yardımı" intro="Bir sonraki adımı bulmak için sık karşılaşılan durumlar ve yanıtlar.">
      {pageJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: pageJsonLd }} />}
      {crumbsJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbsJsonLd }} />}
      {faqJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />}
      {helpSections.map(section => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          {section.items.map(item => (
            <div key={item.id}>
              <h3>{item.question}</h3>
              {item.id === "forgot-password" ? (
                <p>
                  <Link href="/forgot-password">Parola yenileme bağlantısı iste.</Link> E-posta teslimi hizmetin e-posta
                  yapılandırmasına bağlıdır. İstek alındı mesajı e-postanın teslim edildiği anlamına gelmez.
                </p>
              ) : (
                <p>{item.answer}</p>
              )}
            </div>
          ))}
        </section>
      ))}
      <section>
        <h2>Bağlantı, kurulum ve bildirimler</h2>
        <p>
          Bağlantın kesildiğinde yazma işlemi kaydedilmiş gibi gösterilmez ve sonradan sessizce gönderilmek üzere
          kuyruğa alınmaz. Sonucu belirsiz bir işlemde bağlantı gelince güncel kaydı kontrol et.
        </p>
        <p>
          Uygulamayı kurma ve tarayıcı bildirimi desteği cihaz ve tarayıcıya bağlıdır. Push için güvenli HTTPS
          bağlantısı, hizmet yapılandırması ve senin iznin gerekir. iPhone ve iPad’de desteklenen sürümlerde ana ekrana
          ekleme gerekebilir. Bildirim panelinden destek ve izin durumunu kontrol et; tüm cihazlarda teslim garantisi
          yoktur.
        </p>
        <ul className={styles.relatedLinks}>
          <li>
            <Link href="/features">Özellikler</Link>
          </li>
          <li>
            <Link href="/how-it-works">Nasıl çalışır?</Link>
          </li>
          <li>
            <Link href="/privacy">Gizlilik</Link>
          </li>
          <li>
            <Link href="/contact">İletişim ve KVKK başvurusu</Link>
          </li>
        </ul>
      </section>
    </PublicFrame>
  );
}
