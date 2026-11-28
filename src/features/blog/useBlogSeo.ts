import { useEffect } from "react";
import { sanitizeImageUrl } from "@/utils/blogRichText";

export interface BlogSeoConfig {
  title: string;
  description?: string;
  canonicalPath?: string;
  ogType?: "website" | "article";
  image?: string | null;
  noIndex?: boolean;
  articleJsonLd?: {
    headline: string;
    description?: string;
    image?: string | null;
    datePublished?: string;
    dateModified?: string | null;
    authorName?: string;
    authorType?: "Organization" | "Person";
    url?: string;
  };
}

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    el.setAttribute("data-blog-seo", "true");
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
  return el;
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    el.setAttribute("data-blog-seo", "true");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
  return el;
}

/**
 * Cập nhật Page Title, Meta Description, Open Graph, Canonical URL, Robots và JSON-LD Article
 * cho các trang Blog công khai, đồng thời dọn dẹp sạch khi rời trang.
 */
export function useBlogSeo(config: BlogSeoConfig | null) {
  useEffect(() => {
    if (!config || typeof document === "undefined") return;

    const prevTitle = document.title;
    document.title = config.title;

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const canonicalUrl = config.canonicalPath
      ? `${origin}${config.canonicalPath}`
      : typeof window !== "undefined"
        ? window.location.href
        : "";

    if (config.description) {
      upsertMeta("name", "description", config.description);
      upsertMeta("property", "og:description", config.description);
    }

    upsertMeta("property", "og:title", config.title);
    upsertMeta("property", "og:type", config.ogType || "website");
    if (canonicalUrl) {
      upsertMeta("property", "og:url", canonicalUrl);
      upsertCanonical(canonicalUrl);
    }

    const safeImage = sanitizeImageUrl(config.image);
    if (safeImage) {
      upsertMeta("property", "og:image", safeImage);
    }

    upsertMeta("name", "robots", config.noIndex ? "noindex, nofollow" : "index, follow");

    if (config.articleJsonLd && !config.noIndex) {
      const ld: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: config.articleJsonLd.headline,
        description: config.articleJsonLd.description || undefined,
        datePublished: config.articleJsonLd.datePublished || undefined,
        dateModified:
          config.articleJsonLd.dateModified ||
          config.articleJsonLd.datePublished ||
          undefined,
        mainEntityOfPage: config.articleJsonLd.url || canonicalUrl || undefined,
        author: config.articleJsonLd.authorName
          ? {
              "@type": config.articleJsonLd.authorType || "Organization",
              name: config.articleJsonLd.authorName,
            }
          : undefined,
        publisher: {
          "@type": "Organization",
          name: "HaloTicket",
        },
      };
      const safeLdImage = sanitizeImageUrl(config.articleJsonLd.image);
      if (safeLdImage) {
        ld.image = [safeLdImage];
      }

      const jsonLdScript = document.createElement("script");
      jsonLdScript.type = "application/ld+json";
      jsonLdScript.setAttribute("data-blog-seo", "true");
      jsonLdScript.textContent = JSON.stringify(ld);
      document.head.appendChild(jsonLdScript);
    }

    return () => {
      document.title = prevTitle;
      document.head
        .querySelectorAll('[data-blog-seo="true"]')
        .forEach((node) => node.remove());
    };
  }, [config]);
}
