"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Layers, Loader2, Plus } from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { opsApi, type AttributeType, type AttributeValue } from "@/lib/ops-api";
import type { AdminProductDetailDto } from "@/lib/types";

const GROUPS: { type: AttributeType; label: string; key: "sizes" | "colors" | "thicknesses" | "materials" }[] = [
  { type: "SIZE", label: "Kích thước", key: "sizes" },
  { type: "COLOR", label: "Màu", key: "colors" },
  { type: "THICKNESS", label: "Độ dày", key: "thicknesses" },
  { type: "MATERIAL", label: "Chất liệu", key: "materials" },
];

interface Props {
  product: AdminProductDetailDto;
  onChanged: (p: AdminProductDetailDto) => void;
}

/** Pick sizes × colors × thickness × material, set one price, and create every missing SKU in one go (SKU + barcode auto). */
export default function VariantGenerator({ product, onChanged }: Props) {
  const [attrs, setAttrs] = useState<AttributeValue[]>([]);
  const [picked, setPicked] = useState<Record<string, string[]>>({ sizes: [], colors: [], thicknesses: [], materials: [] });
  const [newValue, setNewValue] = useState<Record<string, string>>({});
  const [price, setPrice] = useState("");
  const [compare, setCompare] = useState("");
  const [cost, setCost] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    opsApi.attributes().then(setAttrs).catch(() => setAttrs([]));
  }, []);

  const count = useMemo(
    () => GROUPS.reduce((n, g) => n * Math.max(1, picked[g.key].length), 1),
    [picked]
  );
  const anyPicked = GROUPS.some((g) => picked[g.key].length > 0);

  function toggle(key: string, value: string) {
    setPicked((p) => ({ ...p, [key]: p[key].includes(value) ? p[key].filter((v) => v !== value) : [...p[key], value] }));
  }

  async function addValue(type: AttributeType, key: string) {
    const value = (newValue[key] ?? "").trim();
    if (!value) return;
    try {
      const created = await opsApi.createAttribute({ attributeType: type, value, sortOrder: 99 });
      setAttrs((a) => [...a, created]);
      toggle(key, created.value);
      setNewValue((n) => ({ ...n, [key]: "" }));
    } catch (err) {
      setMsg({ ok: false, text: err instanceof AdminApiError ? err.detail : "Không thêm được giá trị" });
    }
  }

  async function generate() {
    setMsg(null);
    if (!anyPicked) return setMsg({ ok: false, text: "Chọn ít nhất 1 kích thước, màu, độ dày hoặc chất liệu." });
    if (!price) return setMsg({ ok: false, text: "Nhập giá bán (đã gồm VAT)." });
    setBusy(true);
    try {
      const created = await opsApi.generateVariants(product.id, {
        sizes: picked.sizes,
        colors: picked.colors,
        thicknesses: picked.thicknesses,
        materials: picked.materials,
        priceVnd: Number(price),
        compareAtVnd: compare ? Number(compare) : null,
        costVnd: Number(cost || 0),
      });
      onChanged(await adminApi.getProduct(product.id));
      setMsg({ ok: true, text: created.length ? `Đã tạo ${created.length} biến thể mới (SKU và mã vạch tự sinh).` : "Các tổ hợp đã có sẵn, không tạo thêm." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof AdminApiError ? err.detail : "Không tạo được biến thể" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
        <Layers className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold">Tạo biến thể hàng loạt</h2>
          <p className="text-xs text-[var(--text-secondary)]">Chọn các giá trị, hệ thống tạo đủ tổ hợp còn thiếu. Kích thước dài 2m mặc định.</p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <fieldset key={g.key}>
            <legend className="mb-1.5 text-xs font-semibold">{g.label}</legend>
            <div className="flex flex-wrap gap-1.5">
              {attrs
                .filter((a) => a.attributeType === g.type && a.active)
                .map((a) => {
                  const on = picked[g.key].includes(a.value);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(g.key, a.value)}
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                        on ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white" : "border-[var(--border-subtle)] hover:bg-slate-50"
                      }`}
                    >
                      {a.colorHex && <span className="h-3 w-3 rounded-full border border-black/10" style={{ background: a.colorHex }} aria-hidden="true" />}
                      {on && <Check className="h-3 w-3" aria-hidden="true" />}
                      {a.value}
                    </button>
                  );
                })}
              <span className="inline-flex items-center gap-1">
                <input
                  aria-label={`Thêm ${g.label.toLowerCase()} mới`}
                  value={newValue[g.key] ?? ""}
                  onChange={(e) => setNewValue((n) => ({ ...n, [g.key]: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void addValue(g.type, g.key))}
                  placeholder="+ thêm mới"
                  className="h-8 w-28 rounded-full border border-dashed border-[var(--border-subtle)] px-3 text-xs"
                />
                <button type="button" aria-label="Thêm" onClick={() => void addValue(g.type, g.key)} className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] hover:bg-slate-50">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            </div>
          </fieldset>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <label className="text-xs font-medium">
          Giá bán (đã gồm VAT) *
          <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1 h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm" />
        </label>
        <label className="text-xs font-medium">
          Giá gốc gạch ngang
          <input type="number" min={0} value={compare} onChange={(e) => setCompare(e.target.value)} className="mt-1 h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm" />
        </label>
        <label className="text-xs font-medium">
          Giá vốn
          <input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} className="mt-1 h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm" />
        </label>
        <div className="flex items-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => void generate()}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded bg-[var(--brand-primary)] px-3 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Tạo {anyPicked ? count : 0} biến thể
          </button>
        </div>
      </div>
      {msg && (
        <p role="status" className={`mt-3 rounded px-3 py-2 text-xs ${msg.ok ? "border border-emerald-200 bg-emerald-50 text-emerald-800" : "border border-red-200 bg-red-50 text-[var(--status-danger)]"}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
