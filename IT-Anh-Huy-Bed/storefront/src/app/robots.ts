import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const site =
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") ||
    "https://suckhoegiacngu-anhhuy.com";
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/tai-khoan", "/gio-hang", "/thanh-toan"],
      },
    ],
    sitemap: `${site}/sitemap.xml`,
  };
}
