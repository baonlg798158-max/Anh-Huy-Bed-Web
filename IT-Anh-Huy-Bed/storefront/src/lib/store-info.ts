import { getStoreInfo, resolveMediaUrl } from "@/lib/api-client";
import type { StoreInfo } from "@/lib/types";

export interface HomeBanner {
  imageUrl: string;
  title: string;
  subtitle: string;
  link: string;
}

export async function loadStoreInfo(): Promise<StoreInfo> {
  try {
    const info = await getStoreInfo();
    return info && typeof info === "object" ? info : {};
  } catch {
    return {};
  }
}

/** Chấp nhận cả URL tuyệt đối (https://...) lẫn URL nội bộ (/media/...) khi chạy local / Wi-Fi. */
function validMedia(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const t = url.trim();
  if (!/^(https?:\/\/|\/)/i.test(t)) return null;
  return resolveMediaUrl(t);
}

export function parseBanners(info: StoreInfo): HomeBanner[] {
  const raw = info["home.banners"];
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: HomeBanner[] = [];
    for (const b of arr) {
      if (typeof b !== "object" || b === null) continue;
      const o = b as Record<string, unknown>;
      const img = validMedia(o.imageUrl);
      if (!img) continue;
      out.push({
        imageUrl: img,
        title: typeof o.title === "string" ? o.title : "",
        subtitle: typeof o.subtitle === "string" ? o.subtitle : "",
        link: typeof o.link === "string" ? o.link : "",
      });
      if (out.length >= 6) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function phoneDigits(phone: string | undefined): string {
  return (phone ?? "").replace(/[^0-9+]/g, "");
}

export interface LookItem {
  productSlug: string;
  x: number;
  y: number;
}

export interface HomeLook {
  imageUrl: string;
  title: string;
  subtitle: string;
  items: LookItem[];
}

const clampPct = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 50;

export function parseLooks(info: StoreInfo): HomeLook[] {
  const raw = info["home.looks"];
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: HomeLook[] = [];
    for (const l of arr) {
      if (typeof l !== "object" || l === null) continue;
      const o = l as Record<string, unknown>;
      const img = validMedia(o.imageUrl);
      if (!img) continue;
      const items = (Array.isArray(o.items) ? o.items : [])
        .filter((i): i is Record<string, unknown> => typeof i === "object" && i !== null)
        .filter((i) => typeof i.productSlug === "string" && i.productSlug.length > 0)
        .map((i) => ({ productSlug: i.productSlug as string, x: clampPct(i.x), y: clampPct(i.y) }))
        .slice(0, 8);
      out.push({
        imageUrl: img,
        title: typeof o.title === "string" ? o.title : "",
        subtitle: typeof o.subtitle === "string" ? o.subtitle : "",
        items,
      });
      if (out.length >= 8) break;
    }
    return out;
  } catch {
    return [];
  }
}

export interface BedStoryImages {
  room?: string;
  sheet?: string;
  blanket?: string;
  pillow?: string;
  pillowcase?: string;
  bolster?: string;
}

export function parseBedStory(info: StoreInfo): BedStoryImages {
  const raw = info["home.bedstory"];
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const out: BedStoryImages = {};
    for (const k of ["room", "sheet", "blanket", "pillow", "pillowcase", "bolster"] as const) {
      const img = validMedia(obj?.[k]);
      if (img) out[k] = img;
    }
    return out;
  } catch {
    return {};
  }
}

export interface HomeReview {
  name: string;
  place?: string;
  text: string;
  avatarUrl?: string;
  rating?: number;
}

export function parseReviews(info: StoreInfo): HomeReview[] {
  const raw = info["home.reviews"];
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: HomeReview[] = [];
    for (const r of arr) {
      if (typeof r !== "object" || r === null) continue;
      const o = r as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.trim() : "";
      const text = typeof o.text === "string" ? o.text.trim() : "";
      if (!name || !text) continue;
      const rating =
        typeof o.rating === "number" && Number.isInteger(o.rating) && o.rating >= 1 && o.rating <= 5
          ? o.rating
          : undefined;
      const avatar = validMedia(o.avatarUrl) ?? undefined;
      out.push({
        name: name.slice(0, 80),
        text: text.slice(0, 400),
        place: typeof o.place === "string" && o.place.trim() ? o.place.trim().slice(0, 80) : undefined,
        avatarUrl: avatar,
        rating,
      });
      if (out.length >= 12) break;
    }
    return out;
  } catch {
    return [];
  }
}
