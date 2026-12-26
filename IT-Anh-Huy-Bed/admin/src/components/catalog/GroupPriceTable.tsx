"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, Tags } from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { formatVnd } from "@/lib/format";
import { opsApi } from "@/lib/ops-api";
import type { AdminProductDetailDto, CustomerGroup } from "@/lib/types";

/** Price per customer group for each variant. Empty cell = the group pays the normal price. All prices include VAT. */
export default function GroupPriceTable({ product }: { product: AdminProductDetailDto }) {
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [cells, setCells] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const variants = product.variants.filter((v) => v.active);

  useEffect(() => {
    if (variants.length === 0) return;
    Promise.all([adminApi.listCustomerGroups(), opsApi.pricesForVariants(variants.map((v) => v.id))])
      .then(([g, prices]) => {
        setGroups(g);
        const next: Record<string, string> = {};
        prices.forEach((p) => (next[`${p.customerGroupId}:${p.variantId}`] = String(p.priceVnd)));
        setCells(next);
      })
      .catch(() => setMsg({ ok: false, text: "Không tải được bảng giá" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id, variants.length]);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const items = groups.flatMap((g) =>
        variants.map((v) => {
          const raw = (cells[`${g.id}:${v.id}`] ?? "").trim();
          return { customerGroupId: g.id, variantId: v.id, priceVnd: raw ? Number(raw) : null };
        })
      );
      await opsApi.savePrices(items);
      setMsg({ ok: true, text: "Đã lưu bảng giá theo nhóm khách." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof AdminApiError ? err.detail : "Lưu bảng giá thất bại" });
    } finally {
      setBusy(false);
    }
  }

  if (variants.length === 0) return null;

  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2">
          <Tags className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">Giá theo nhóm khách hàng</h2>
            <p className="text-xs text-[var(--text-secondary)]">Để trống = dùng giá bán thường. Giá đã gồm VAT {product.vatRate}%.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy || groups.length === 0}
          className="inline-flex h-9 items-center gap-2 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
          Lưu bảng giá
        </button>
      </div>
      {groups.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--text-secondary)]">Chưa có nhóm khách. Tạo nhóm (ví dụ: Khách sỉ, Đại lý, VIP) ở mục Khách hàng.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-[var(--text-secondary)]">
                <th className="py-2 pr-3 font-medium">Biến thể</th>
                <th className="py-2 pr-3 font-medium">Giá thường</th>
                {groups.map((g) => (
                  <th key={g.id} className="py-2 pr-3 font-medium">{g.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => (
                <tr key={v.id} className="border-b border-[var(--border-subtle)] last:border-0">
                  <td className="py-2 pr-3">
                    <div className="font-medium">{[v.sizeLabel, v.colorLabel, v.thicknessLabel].filter(Boolean).join(" · ") || v.sku}</div>
                    <div className="font-mono text-[11px] text-[var(--text-secondary)]">{v.sku}</div>
                  </td>
                  <td className="py-2 pr-3 tabular-nums">{formatVnd(v.priceVnd)}</td>
                  {groups.map((g) => (
                    <td key={g.id} className="py-2 pr-3">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Giá ${g.name} cho ${v.sku}`}
                        value={cells[`${g.id}:${v.id}`] ?? ""}
                        onChange={(e) => setCells((c) => ({ ...c, [`${g.id}:${v.id}`]: e.target.value }))}
                        placeholder="—"
                        className="h-8 w-32 rounded border border-[var(--border-subtle)] px-2 text-sm tabular-nums"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {msg && (
        <p role="status" className={`mt-3 rounded px-3 py-2 text-xs ${msg.ok ? "border border-emerald-200 bg-emerald-50 text-emerald-800" : "border border-red-200 bg-red-50 text-[var(--status-danger)]"}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
