import { cache } from "react";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { ApiError, getProductBySlug, resolveMediaUrl } from "@/lib/api-client";
import { loadStoreInfo } from "@/lib/store-info";
import { ProductDetailClient } from "@/components/catalog/ProductDetailClient";
import type { PublicProductDetail } from "@/lib/types";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

// BUG FIXED: Bọc React.cache() để generateMetadata() và ProductDetailPage() không gọi trùng 2 lần API trên cùng 1 SSR request
const fetchProductOnce = cache(async (slug: string) => getProductBySlug(slug));

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const product = await fetchProductOnce(slug);
    const primary =
      product.images?.find((i) => i.primaryImage)?.imageUrl ??
      product.images?.[0]?.imageUrl ??
      null;
    const ogImg = resolveMediaUrl(primary);
    return {
      title: product.name,
      description:
        product.summary ??
        `Mua ${product.name} chính hãng tại Ánh Huy Bed — giao lắp tận nơi, bảo hành điện tử.`,
      alternates: {
        canonical: `/san-pham/${encodeURIComponent(product.slug)}`,
      },
      openGraph: {
        title: `${product.name} | Ánh Huy Bed`,
        description:
          product.summary ??
          `Chi tiết sản phẩm ${product.name} chính hãng tại Ánh Huy Bed.`,
        images: ogImg ? [{ url: ogImg }] : undefined,
      },
    };
  } catch {
    return {
      title: "Chi tiết sản phẩm",
    };
  }
}

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const { slug } = await params;
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  let product: PublicProductDetail | null = null;
  let initialError: string | null = null;
  let initialNotFound = false;

  const info = await loadStoreInfo();
  try {
    product = await fetchProductOnce(slug);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      initialNotFound = true;
    } else if (err instanceof ApiError) {
      initialError = err.detail;
    } else {
      initialError = "Không thể kết nối máy chủ để tải chi tiết sản phẩm.";
    }
  }

  const prices = (product?.variants ?? [])
    .map((v) => v.priceVnd)
    .filter((p) => p > 0);
  const lowPrice = prices.length ? Math.min(...prices) : undefined;
  const highPrice = prices.length ? Math.max(...prices) : undefined;
  const jsonLd = product
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description: product.summary || product.description || product.name,
        brand: { "@type": "Brand", name: product.brand || "Ánh Huy Bed" },
        ...(lowPrice
          ? {
              offers: {
                "@type": "AggregateOffer",
                priceCurrency: "VND",
                lowPrice,
                highPrice: highPrice ?? lowPrice,
                offerCount: product.variants.length,
                availability: product.variants.some((v) => v.inStock)
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
              },
            }
          : {}),
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <ProductDetailClient
        slug={slug}
        initialProduct={product}
        initialError={initialError}
        initialNotFound={initialNotFound}
        phone={info["store.phone"]?.trim() ?? ""}
      />
    </>
  );
}
