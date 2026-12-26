"use client";

import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import { opsApi, type VariantHit } from "@/lib/ops-api";
import { inputCls } from "@/components/ui/kit";

/** Type SKU / barcode / name, or scan a barcode and press Enter, to pick a variant. */
export default function VariantPicker({ onPick, placeholder }: { onPick: (v: VariantHit) => void; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    timer.current = setTimeout(() => {
      opsApi.searchVariants(q.trim()).then((h) => { setHits(h); setOpen(true); }).catch(() => setHits([]));
    }, 250);
  }, [q]);

  function pick(v: VariantHit) {
    onPick(v);
    setQ("");
    setHits([]);
    setOpen(false);
  }

  async function onEnter() {
    const term = q.trim();
    if (!term) return;
    const list = await opsApi.searchVariants(term).catch(() => [] as VariantHit[]);
    const exact = list.find((h) => h.barcode === term || h.sku.toLowerCase() === term.toLowerCase()) ?? (list.length === 1 ? list[0] : undefined);
    if (exact) pick(exact);
    else { setHits(list); setOpen(true); }
  }

  return (
    <div className="relative">
      <label className="relative block">
        <span className="sr-only">Tìm sản phẩm</span>
        <ScanBarcode className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
        <input
          aria-label="Tìm sản phẩm"
          className={`${inputCls} pl-8`}
          value={q}
          placeholder={placeholder ?? "Quét mã vạch hoặc gõ SKU / tên sản phẩm"}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => hits.length && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); void onEnter(); }
            if (e.key === "Escape") setOpen(false);
          }}
        />
      </label>
      {open && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded border border-[var(--border-subtle)] bg-white shadow-lg" role="listbox">
          {hits.map((h) => (
            <li key={h.variantId}>
              <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-[var(--bg-page)]" onClick={() => pick(h)}>
                <span>
                  <span className="font-medium">{h.productName}</span>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    {h.sku}
                    {[h.sizeLabel, h.colorLabel, h.thicknessLabel, h.materialLabel].filter(Boolean).map((x) => ` · ${x}`).join("")}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-[var(--text-secondary)]">Tồn {h.available}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
