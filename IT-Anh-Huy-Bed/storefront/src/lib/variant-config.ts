import type { PublicProductDetail, PublicVariant } from "@/lib/types";

/** Các chiều cấu hình của một biến thể. "spec" = chất liệu + độ dày. */
export type DimKey = "size" | "color" | "spec";
export type Selection = Record<DimKey, string | null>;

export const DIM_KEYS: DimKey[] = ["size", "color", "spec"];

export const DIM_TITLES: Record<DimKey, string> = {
  size: "Kích thước",
  color: "Màu",
  spec: "Chất liệu / độ dày",
};

export function specLabel(v: PublicVariant): string | null {
  const parts = [v.materialLabel, v.thicknessLabel]
    .map((x) => (x ?? "").trim())
    .filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

export function dimValue(v: PublicVariant, key: DimKey): string | null {
  if (key === "size") return v.sizeLabel?.trim() || null;
  if (key === "color") return v.colorLabel?.trim() || null;
  return specLabel(v);
}

export function selectionOf(v: PublicVariant | null): Selection {
  return {
    size: v ? dimValue(v, "size") : null,
    color: v ? dimValue(v, "color") : null,
    spec: v ? dimValue(v, "spec") : null,
  };
}

/** Các giá trị khác nhau theo thứ tự xuất hiện. */
export function dimValues(variants: PublicVariant[], key: DimKey): string[] {
  const out: string[] = [];
  for (const v of variants) {
    const val = dimValue(v, key);
    if (val && !out.includes(val)) out.push(val);
  }
  return out;
}

export function exactVariant(variants: PublicVariant[], sel: Selection): PublicVariant | null {
  return (
    variants.find((v) => DIM_KEYS.every((k) => sel[k] === null || dimValue(v, k) === sel[k])) ?? null
  );
}

/**
 * Biến thể tốt nhất khi khách chọn `key = value`: giữ được nhiều lựa chọn
 * khác nhất, ưu tiên còn hàng.
 */
export function bestVariantFor(
  variants: PublicVariant[],
  sel: Selection,
  key: DimKey,
  value: string
): PublicVariant | null {
  let best: PublicVariant | null = null;
  let bestScore = -1;
  for (const v of variants) {
    if (dimValue(v, key) !== value) continue;
    let score = v.inStock ? 1 : 0;
    for (const k of DIM_KEYS) if (k !== key && sel[k] !== null && dimValue(v, k) === sel[k]) score += 4;
    if (score > bestScore) {
      best = v;
      bestScore = score;
    }
  }
  return best;
}

export function variantImage(product: PublicProductDetail, v: PublicVariant | null): string | null {
  if (v?.imageUrl) return v.imageUrl;
  if (v) {
    const img = (product.images ?? []).find((i) => i.variantId === v.id && i.imageUrl);
    if (img) return img.imageUrl;
  }
  const primary = (product.images ?? []).find((i) => i.primaryImage) ?? (product.images ?? [])[0];
  return primary?.imageUrl ?? null;
}

export interface BedSize {
  widthM: number;
  lengthM: number;
}

/** "1m6x2m", "1m6 x 2m", "1.6x2m", "160x200" → {1.6, 2}. */
export function parseBedSize(label: string | null): BedSize | null {
  if (!label) return null;
  const s = label.toLowerCase().replace(/\s+/g, "").replace(/,/g, ".");
  const m = s.match(/^(\d+)m(\d*)[x×*](\d+)m(\d*)$/);
  if (m) {
    const w = Number(`${m[1]}.${m[2] || "0"}`);
    const l = Number(`${m[3]}.${m[4] || "0"}`);
    if (w > 0 && l > 0) return { widthM: w, lengthM: l };
  }
  const d = s.match(/^(\d+(?:\.\d+)?)(m|cm)?[x×*](\d+(?:\.\d+)?)(m|cm)?$/);
  if (d) {
    let w = Number(d[1]);
    let l = Number(d[3]);
    if (w > 20) w /= 100;
    if (l > 20) l /= 100;
    if (w > 0 && l > 0) return { widthM: w, lengthM: l };
  }
  return null;
}

/** "25cm", "25 cm", "dày 25" → 25 */
export function parseThicknessCm(label: string | null | undefined): number | null {
  if (!label) return null;
  const m = label.replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(cm|mm)?/i);
  if (!m) return null;
  const n = Number(m[1]);
  if (!(n > 0)) return null;
  return m[2]?.toLowerCase() === "mm" ? n / 10 : n;
}

export function formatMeters(m: number): string {
  return `${m.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} m`;
}

/** Nhãn đầy đủ cho số đo, vd "Rộng 1,6 m × dài 2 m · dày 25 cm". */
export function measureText(v: PublicVariant | null): string | null {
  if (!v) return null;
  const size = parseBedSize(v.sizeLabel);
  const thick = parseThicknessCm(v.thicknessLabel);
  const parts: string[] = [];
  if (size) parts.push(`Rộng ${formatMeters(size.widthM)} × dài ${formatMeters(size.lengthM)}`);
  else if (v.sizeLabel) parts.push(v.sizeLabel);
  if (thick) parts.push(`dày ${thick.toLocaleString("vi-VN")} cm`);
  return parts.length ? parts.join(" · ") : null;
}
