import type { Metadata } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import {
  SiteHeader,
  TEXT_SIZE_BOOT_SCRIPT,
  type HeaderCategory,
} from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ChatPanel } from "@/components/layout/ChatPanel";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { QuickViewModal } from "@/components/catalog/QuickViewModal";
import { MotionProvider } from "@/components/ui/MotionProvider";
import { getCategories } from "@/lib/api-client";
import { loadStoreInfo } from "@/lib/store-info";
import "@/styles/globals.css";
import "@/styles/footer-ink.css";

const beVietnamPro = localFont({
  src: [
    { path: "./fonts/be-vietnam-pro-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/be-vietnam-pro-vietnamese-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/be-vietnam-pro-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/be-vietnam-pro-vietnamese-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/be-vietnam-pro-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/be-vietnam-pro-vietnamese-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/be-vietnam-pro-latin-700.woff2", weight: "700", style: "normal" },
    { path: "./fonts/be-vietnam-pro-vietnamese-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-sans",
  display: "swap",
});

const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces-latin-500-700.woff2", weight: "500 700", style: "normal" },
    { path: "./fonts/fraunces-vietnamese-500-700.woff2", weight: "500 700", style: "normal" },
  ],
  variable: "--font-serif",
  display: "swap",
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  "https://suckhoegiacngu-anhhuy.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Ánh Huy Bed — Chăn, Ga, Gối, Nệm & Sức Khỏe Giấc Ngủ",
    template: "%s | Ánh Huy Bed",
  },
  description:
    "Hệ thống chăn ga Tencel, Cotton, gối, nệm nâng đỡ cột sống chính hãng. Đủ kích thước 1m2 đến 2m2, giao lắp tận phòng, bảo hành điện tử minh bạch.",
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "Ánh Huy Bed",
    title: "Ánh Huy Bed — Chăn, Ga, Gối, Nệm & Sức Khỏe Giấc Ngủ",
    description:
      "Chăn ga Tencel, Cotton, gối, nệm chính hãng chuẩn kích thước giường Việt, bảo hành điện tử minh bạch.",
    images: [{ url: "/og-cover.png", width: 1200, height: 630, alt: "Ánh Huy Bed" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ánh Huy Bed — Chăn, Ga, Gối, Nệm & Sức Khỏe Giấc Ngủ",
    images: ["/og-cover.png"],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const [info, cats] = await Promise.all([
    loadStoreInfo(),
    getCategories().catch(() => []),
  ]);
  const storePhone = info["store.phone"]?.trim() ?? "";
  const storeAddress = info["store.address"]?.trim() ?? "";
  const storeName = info["store.name"]?.trim() || "Ánh Huy Bed";

  const list = Array.isArray(cats) ? cats : [];
  const headerCategories: HeaderCategory[] = list
    .filter((c) => c.parentId === null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      children: list
        .filter((x) => x.parentId === c.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((x) => ({ slug: x.slug, name: x.name })),
    }));

  return (
    <html
      lang="vi"
      className={`${beVietnamPro.variable} ${fraunces.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: TEXT_SIZE_BOOT_SCRIPT }}
        />
      </head>
      <body className="flex min-h-screen flex-col">
        <MotionProvider>
          <SiteHeader categories={headerCategories} phone={storePhone} />
          <main className="flex-1">{children}</main>
          <SiteFooter
            phone={storePhone}
            address={storeAddress}
            storeName={storeName}
            categories={headerCategories}
          />
          <CartDrawer />
          <QuickViewModal />
          <ChatPanel phone={storePhone} />
        </MotionProvider>
      </body>
    </html>
  );
}
