import type { MetadataRoute } from "next";
import { getCategories, getProducts } from "@/lib/api-client";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site =
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") ||
    "https://suckhoegiacngu-anhhuy.com";
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${site}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${site}/san-pham`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${site}/tra-cuu-don-hang`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${site}/tra-cuu-bao-hanh`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];

  try {
    const [cats, prods] = await Promise.all([
      getCategories().catch(() => []),
      getProducts({ sort: "newest", page: 0, sizePage: 100 }).catch(() => null),
    ]);
    const catRoutes: MetadataRoute.Sitemap = (Array.isArray(cats) ? cats : []).map((c) => ({
      url: `${site}/san-pham?category=${encodeURIComponent(c.slug)}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    const prodRoutes: MetadataRoute.Sitemap = (prods?.items ?? []).map((p) => ({
      url: `${site}/san-pham/${encodeURIComponent(p.slug)}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    }));
    return [...staticRoutes, ...catRoutes, ...prodRoutes];
  } catch {
    return staticRoutes;
  }
}
