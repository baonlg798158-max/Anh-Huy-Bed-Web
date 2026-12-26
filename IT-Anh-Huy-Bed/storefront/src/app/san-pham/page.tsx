import { Suspense } from "react";
import type { Metadata } from "next";
import { ProductCatalogClient } from "@/components/catalog/ProductCatalogClient";
import { ProductCardSkeleton } from "@/components/catalog/ProductCard";

export const metadata: Metadata = {
  title: "Bộ Sưu Tập Chăn Ga Gối Nệm",
  description:
    "Khám phá bộ sưu tập chăn ga Tencel, Cotton, gối, nệm chính hãng Ánh Huy Bed. Lọc nhanh theo kích thước 1m2, 1m4, 1m6, 1m8, 2m2 và khoảng giá.",
};

interface CatalogPageProps {
  searchParams: Promise<{
    q?: string;
    category?: string;
    size?: string;
    sort?: string;
    page?: string;
    price?: string;
  }>;
}

export default async function ProductCatalogPage({
  searchParams,
}: CatalogPageProps) {
  const sp = await searchParams;
  const sort =
    sp.sort === "price_asc" || sp.sort === "price_desc" ? sp.sort : "newest";
  const parsedPage = sp.page ? Number.parseInt(sp.page, 10) : 0;
  const initialPage =
    Number.isNaN(parsedPage) || parsedPage < 0 ? 0 : parsedPage;

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[var(--container-max)] px-4 py-10 sm:px-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        </div>
      }
    >
      <ProductCatalogClient
        initialQuery={sp.q ?? ""}
        initialCategory={sp.category ?? ""}
        initialSize={sp.size ?? ""}
        initialSort={sort}
        initialPage={initialPage}
        initialPrice={sp.price ?? ""}
      />
    </Suspense>
  );
}
