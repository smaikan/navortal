import type { Metadata } from "next";
import { legalLinks } from "../features/legal/links";
import { legalProfile } from "../features/legal/profile";

export const publicPaths = ["/", "/features", "/how-it-works", "/help", ...legalLinks.map(link => link.href)] as const;
export type PublicPath = (typeof publicPaths)[number];
type Environment = Record<string, string | undefined>;

export const siteTitle = "Navortal — Tüm İşlerin, Planların ve Zamanın Tek Yerde";
export const siteDescription =
  "Görevler, projeler, gün planı, takvim, rutinler, notlar, odak sayacı ve gerçek çalışma analizi tek ücretsiz alanda. Reklamsız, aboneliksiz ve Türkçe.";

// These public files identify the site and help crawlers discover it; they are not private pages.
export const publicMetadataAssetPaths = [
  "/favicon.ico",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-icon.png",
  "/og-navortal.png",
  "/manifest.webmanifest",
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/llms-full.txt",
] as const;

/** Herkese açık sayfaların gerçek son içerik güncelleme tarihleri; yapay tarih üretilmez. */
export const publicPageModified: Record<PublicPath, string> = {
  "/": "2026-12-01",
  "/features": "2026-12-01",
  "/how-it-works": "2026-12-01",
  "/help": "2026-12-01",
  "/privacy-notice": "2026-11-27",
  "/privacy": "2026-11-27",
  "/cookies": "2026-11-27",
  "/terms": "2026-11-27",
  "/contact": "2026-11-27",
};

export function isIndexablePublicPath(path: string, env: Environment = process.env) {
  return (
    publicPaths.some(candidate => candidate === path) &&
    (!legalLinks.some(link => link.href === path) || legalProfile(env).ready)
  );
}

/** Yayın ayarları Host başlığından veya tarayıcı kimliğinden türetilmez. */
export function siteSettings(env: Environment = process.env) {
  const value = env.SITE_URL?.trim();
  let origin: string | undefined;
  if (value) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error("SITE_URL must be a public HTTPS origin.");
    }
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      !url.hostname.includes(".") ||
      url.hostname.endsWith(".localhost") ||
      url.hostname.endsWith(".local") ||
      /^[\d.]+$/.test(url.hostname) ||
      url.hostname.includes(":")
    ) {
      throw new Error("SITE_URL must be a public HTTPS origin without a path or credentials.");
    }
    origin = url.origin;
  }
  if (env.SITE_INDEXING && !["true", "false"].includes(env.SITE_INDEXING))
    throw new Error("SITE_INDEXING must be true or false.");
  if (env.SITE_INDEXING === "true" && !origin) throw new Error("Indexing requires SITE_URL.");
  const index = Boolean(
    origin &&
    env.SITE_INDEXING === "true" &&
    env.NODE_ENV === "production" &&
    (!env.VERCEL_ENV || env.VERCEL_ENV === "production"),
  );
  return { origin, index };
}

const shareImage = "/og-navortal.png";

/** JSON-LD çıktısında kapanış etiketi enjeksiyonunu önler. */
function serializeJsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

const applicationFeatures = [
  "Alt görevli görev ağacı ve süre tahminleri",
  "Saatli ve saatsiz gün planı ile otomatik planlama önerisi",
  "Tek görev görünümü ve sakin görünüm",
  "Sayfalar arasında korunan çalışma sayacı ve Pomodoro",
  "Tekrar eden rutinler, aylık takvim ve özel günler",
  "Projeler, havuz, kategoriler ve notlar",
  "Eisenhower matrisi ile önceliklendirme",
  "Plan ve gerçek çalışma karşılaştırma analizleri",
  "İsteğe bağlı tarayıcı hatırlatmaları ve PWA kurulumu",
] as const;

/** Arama motorları ve yapay zekâ araçları için ürün özeti; alan adı yoksa üretilmez. */
export function structuredData(description: string, env: Environment = process.env) {
  const { origin } = siteSettings(env);
  if (!origin) return null;
  const data = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${origin}/#application`,
    name: "Navortal",
    url: `${origin}/`,
    description,
    image: `${origin}${shareImage}`,
    applicationCategory: "ProductivityApplication",
    applicationSubCategory: "TaskManagementApplication",
    operatingSystem: "Web",
    browserRequirements: "Modern web tarayıcısı ve JavaScript desteği gerekir.",
    inLanguage: "tr",
    isAccessibleForFree: true,
    dateModified: publicPageModified["/"],
    softwareHelp: { "@type": "CreativeWork", url: `${origin}/help` },
    featureList: [...applicationFeatures],
    offers: { "@type": "Offer", price: "0", priceCurrency: "TRY" },
    publisher: {
      "@type": "Organization",
      "@id": `${origin}/#organization`,
      name: "Navortal",
      url: `${origin}/`,
      description:
        "Görev yönetimi, gün planlama, çalışma sayacı, Pomodoro ve kişisel analiz araçları sunan ücretsiz, reklamsız Türkçe web planlayıcısı.",
      // Google arama küçük görseli şeffaf köşeleri beyaza boyuyor; tam dolgu maskable kare köşe artığı bırakmaz.
      logo: {
        "@type": "ImageObject",
        url: `${origin}/icon-maskable-512.png`,
        width: 512,
        height: 512,
      },
      email: "info@navortal.com.tr",
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "info@navortal.com.tr",
        url: `${origin}/contact`,
        availableLanguage: "tr",
      },
    },
  };
  return serializeJsonLd(data);
}

/** Google'ın arama sonucunda site adını "Navortal" göstermesi için ana sayfada kullanılır. */
export function websiteData(env: Environment = process.env) {
  const { origin } = siteSettings(env);
  if (!origin) return null;
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: "Navortal",
    alternateName: ["Navortal Planlayıcı"],
    description: siteDescription,
    url: `${origin}/`,
    inLanguage: "tr",
    publisher: { "@id": `${origin}/#organization` },
  });
}

/** İç sayfalarda varlık grafiğini ana site ve uygulama kimliğine bağlar. */
export function webPageData(
  path: PublicPath,
  name: string,
  description: string,
  type: "WebPage" | "ContactPage" | "CollectionPage" = "WebPage",
  env: Environment = process.env,
) {
  const { origin } = siteSettings(env);
  if (!origin) return null;
  const url = new URL(path, origin).href;
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${url}#webpage`,
    name,
    description,
    url,
    inLanguage: "tr",
    dateModified: publicPageModified[path],
    isPartOf: { "@id": `${origin}/#website` },
    about: { "@id": `${origin}/#application` },
  });
}

/** İç sayfalarda hiyerarşi bağlantısını makine-okunur biçimde sunar. */
export function breadcrumbData(items: readonly { name: string; path: PublicPath }[], env: Environment = process.env) {
  const { origin } = siteSettings(env);
  if (!origin || items.length === 0) return null;
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: new URL(item.path, origin).href,
    })),
  });
}

export type FaqItem = { readonly question: string; readonly answer: string };

/** Yalnız sayfada görünür olarak sunulan soru-cevaplardan FAQPage JSON-LD üretir. */
export function faqData(path: PublicPath, items: readonly FaqItem[], env: Environment = process.env) {
  const { origin } = siteSettings(env);
  if (!origin || items.length === 0) return null;
  const url = new URL(path, origin).href;
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    inLanguage: "tr",
    mainEntity: items.map(item => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  });
}

export type HowToStepItem = { readonly name: string; readonly text: string };

/** Sayfada görünür adım listesiyle birebir eşleşen HowTo JSON-LD üretir. */
export function howToData(
  path: PublicPath,
  name: string,
  description: string,
  steps: readonly HowToStepItem[],
  env: Environment = process.env,
) {
  const { origin } = siteSettings(env);
  if (!origin || steps.length === 0) return null;
  const url = new URL(path, origin).href;
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": `${url}#howto`,
    name,
    description,
    inLanguage: "tr",
    step: steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  });
}

export function publicMetadata(
  path: PublicPath,
  title: string,
  description: string,
  env: Environment = process.env,
): Metadata {
  const { origin, index: deploymentIndex } = siteSettings(env);
  const index = deploymentIndex && isIndexablePublicPath(path, env);
  const fullTitle = path === "/" ? siteTitle : `${title} | Navortal`;
  return {
    title: { absolute: fullTitle },
    description,
    robots: { index, follow: index },
    ...(origin
      ? {
          metadataBase: new URL(origin),
          alternates: { canonical: new URL(path, origin).href },
          openGraph: {
            type: "website",
            locale: "tr_TR",
            siteName: "Navortal",
            title: fullTitle,
            description,
            url: new URL(path, origin).href,
            images: [{ url: shareImage, width: 1200, height: 630, alt: siteTitle }],
          },
          twitter: { card: "summary_large_image", title: fullTitle, description, images: [shareImage] },
        }
      : {}),
  };
}
