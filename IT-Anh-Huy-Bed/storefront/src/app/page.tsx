import { getCategories, getProducts } from "@/lib/api-client";
import {
  loadStoreInfo,
  parseBanners,
  parseLooks,
  parseReviews,
} from "@/lib/store-info";
import {
  HomeExperience,
  type HomeCategorySection,
  type HomeSlide,
} from "@/components/home/HomeExperience";
import type { PublicCategory, PublicProductSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [info, cats, newestPage, cheapPage] = await Promise.all([
    loadStoreInfo(),
    getCategories().catch(() => null),
    getProducts({ sort: "newest", page: 0, sizePage: 12 }).catch(() => null),
    getProducts({ sort: "price_asc", page: 0, sizePage: 12 }).catch(() => null),
  ]);

  const backendAvailable = cats !== null && newestPage !== null;
  const list: PublicCategory[] = Array.isArray(cats) ? cats : [];

  const rootList = list
    .filter((c) => c.parentId === null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 6);

  const catProducts = await Promise.all(
    rootList.map((c) =>
      getProducts({ category: c.slug, sort: "newest", page: 0, sizePage: 8 })
        .then((r) => (Array.isArray(r?.items) ? r.items : []))
        .catch(() => [] as PublicProductSummary[])
    )
  );

  const categories: HomeCategorySection[] = rootList.map((c, idx) => ({
    slug: c.slug,
    name: c.name,
    imageUrl: c.imageUrl ?? null,
    children: list
      .filter((x) => x.parentId === c.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((x) => ({ slug: x.slug, name: x.name })),
    products: catProducts[idx] ?? [],
  }));

  const newest: PublicProductSummary[] = Array.isArray(newestPage?.items)
    ? newestPage.items
    : [];
  const valuePicks: PublicProductSummary[] = (
    Array.isArray(cheapPage?.items) ? cheapPage.items : []
  ).filter((p) => p.inStock);

  const banners = parseBanners(info);
  const slides: HomeSlide[] =
    banners.length > 0
      ? banners.map((b) => ({
          title: b.title,
          subtitle: b.subtitle,
          link: b.link || "/san-pham",
          imageUrl: b.imageUrl,
        }))
      : [
          {
            eyebrow: "Bộ Sưu Tập Chủ Đạo",
            title: "Chăn Ga Gối Nệm Êm Sâu Từng Giấc Ngủ",
            subtitle:
              "Chất liệu Tencel mát mịn, Cotton thoáng khí bốn mùa và nệm nâng đỡ chuẩn cột sống. Đủ kích thước giường từ 1m2 đến 2m2.",
            link: "/san-pham",
            imageUrl: newest[0]?.primaryImageUrl ?? "/images/hero-bedroom.jpg",
          },
          ...categories.slice(0, 3).map((c) => ({
            eyebrow: "Khám Phá Danh Mục",
            title: c.name,
            subtitle: c.children.length
              ? c.children.slice(0, 4).map((x) => x.name).join(" · ")
              : "Tuyển chọn mẫu mới nhất sẵn hàng giao tận phòng.",
            link: `/san-pham?category=${encodeURIComponent(c.slug)}`,
            imageUrl:
              c.products.find((p) => p.primaryImageUrl)?.primaryImageUrl ??
              c.imageUrl ??
              "/images/hero-bedroom.jpg",
          })),
        ];

  return (
    <HomeExperience
      slides={slides}
      categories={categories}
      newest={newest}
      valuePicks={valuePicks}
      looks={parseLooks(info)}
      reviews={parseReviews(info)}
      phone={info["store.phone"]?.trim() ?? ""}
      backendAvailable={backendAvailable}
    />
  );
}
