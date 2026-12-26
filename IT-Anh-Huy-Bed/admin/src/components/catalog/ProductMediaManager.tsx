"use client";

import { useState } from "react";
import { Star, Trash2 } from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { opsApi } from "@/lib/ops-api";
import type { AdminProductDetailDto } from "@/lib/types";
import ImageUploader from "@/components/media/ImageUploader";

interface Props {
  product: AdminProductDetailDto;
  onChanged: (p: AdminProductDetailDto) => void;
}

function variantLabel(v: AdminProductDetailDto["variants"][number]) {
  return [v.sizeLabel, v.colorLabel, v.thicknessLabel, v.materialLabel].filter(Boolean).join(" · ") || v.sku;
}

/** Product gallery: upload many images, choose the cover, link an image to a variant (e.g. a color), delete. */
export default function ProductMediaManager({ product, onChanged }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  async function refresh() {
    onChanged(await adminApi.getProduct(product.id));
  }

  async function run(id: number | null, fn: () => Promise<unknown>) {
    setError(null);
    setBusyId(id);
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.detail : "Thao tác với ảnh thất bại.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h2 className="text-sm font-semibold">Hình ảnh sản phẩm ({product.images.length})</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Ảnh có ngôi sao là ảnh đại diện. Gắn ảnh với biến thể để website đổi ảnh khi khách chọn màu/kích thước.
          </p>
        </div>
      </div>

      <div className="mt-4">
        <ImageUploader
          folder="products"
          onUploaded={(files) =>
            run(null, async () => {
              for (const f of files) {
                await adminApi.addProductImage(product.id, { imageUrl: f.url, altText: product.name });
              }
            })
          }
        />
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[var(--status-danger)]">
          {error}
        </p>
      )}

      {product.images.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {product.images.map((img) => (
            <li
              key={img.id}
              className={`overflow-hidden rounded-lg border ${img.primaryImage ? "border-amber-400 ring-2 ring-amber-200" : "border-[var(--border-subtle)]"}`}
            >
              <div className="relative aspect-square bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.imageUrl} alt={img.altText ?? product.name} className="h-full w-full object-cover" loading="lazy" />
                {img.primaryImage && (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[11px] font-semibold text-amber-950">
                    <Star className="h-3 w-3" aria-hidden="true" /> Ảnh đại diện
                  </span>
                )}
              </div>
              <div className="space-y-1.5 p-2">
                <label className="block text-[11px] text-[var(--text-secondary)]">
                  Gắn biến thể
                  <select
                    value={img.variantId ?? ""}
                    disabled={busyId === img.id}
                    onChange={(e) =>
                      run(img.id, () =>
                        opsApi.updateImage(product.id, img.id, { variantId: e.target.value ? Number(e.target.value) : null })
                      )
                    }
                    className="mt-0.5 h-8 w-full rounded border border-[var(--border-subtle)] bg-white px-1.5 text-xs"
                  >
                    <option value="">Tất cả biến thể</option>
                    {product.variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {variantLabel(v)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex gap-1.5">
                  {!img.primaryImage && (
                    <button
                      type="button"
                      disabled={busyId === img.id}
                      onClick={() => run(img.id, () => opsApi.updateImage(product.id, img.id, { variantId: img.variantId, primaryImage: true }))}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded border border-[var(--border-subtle)] text-xs hover:bg-slate-50"
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" /> Đặt đại diện
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Xóa ảnh"
                    disabled={busyId === img.id}
                    onClick={() => window.confirm("Xóa ảnh này?") && run(img.id, () => adminApi.deleteProductImage(product.id, img.id))}
                    className="inline-flex h-8 w-9 items-center justify-center rounded border border-red-200 text-[var(--status-danger)] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
