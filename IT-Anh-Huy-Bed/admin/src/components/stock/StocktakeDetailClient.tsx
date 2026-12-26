"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Save, Scale, XCircle } from "lucide-react";
import StockTabs from "@/components/stock/StockTabs";
import VariantPicker from "@/components/stock/VariantPicker";
import { Card, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime } from "@/lib/format";
import type { VariantHit } from "@/lib/ops-api";
import { STOCKTAKE_STATUS_LABELS, stockApi, type StocktakeDetail } from "@/lib/stock-api";

type Draft = Record<number, { counted: string; reason: string }>;

export default function StocktakeDetailClient({ stocktakeId }: { stocktakeId: number }) {
  const [d, setD] = useState<StocktakeDetail | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [filter, setFilter] = useState<"all" | "uncounted" | "diff">("all");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const apply = useCallback((r: StocktakeDetail) => {
    setD(r);
    setDraft(Object.fromEntries(r.lines.map((l) => [l.variantId, { counted: l.countedQty === null ? "" : String(l.countedQty), reason: l.reason ?? "" }])));
    setDirty(false);
  }, []);

  useEffect(() => {
    stockApi.stocktake(stocktakeId).then(apply).catch((e) => setMsg({ ok: false, text: errText(e, "Không tải được phiếu kiểm.") }));
  }, [stocktakeId, apply]);

  const editable = d?.summary.status === "DRAFT";

  function payload() {
    return Object.entries(draft).map(([vid, x]) => ({
      variantId: Number(vid),
      countedQty: x.counted.trim() === "" ? null : Math.max(0, Number.parseInt(x.counted, 10) || 0),
      reason: x.reason.trim() || null,
    }));
  }

  async function run(fn: () => Promise<StocktakeDetail>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      apply(await fn());
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Thao tác không thành công.") });
    } finally {
      setBusy(false);
    }
  }

  async function scan(v: VariantHit) {
    if (!d) return;
    const exists = d.lines.some((l) => l.variantId === v.variantId);
    if (exists) {
      // Scanning a product already on the sheet adds one to its count.
      setDraft((x) => ({ ...x, [v.variantId]: { ...x[v.variantId], counted: String((Number.parseInt(x[v.variantId]?.counted || "0", 10) || 0) + 1) } }));
      setDirty(true);
      return;
    }
    await run(async () => {
      const r = await stockApi.saveCounts(d.summary.id, { lines: payload(), addVariantIds: [v.variantId] });
      return stockApi.saveCounts(r.summary.id, { lines: [{ variantId: v.variantId, countedQty: 1 }] });
    }, `Đã thêm ${v.sku}.`);
  }

  async function balance() {
    if (!d) return;
    await run(async () => {
      await stockApi.saveCounts(d.summary.id, { lines: payload() });
      return stockApi.balanceStocktake(d.summary.id);
    }, "Đã cân bằng kho theo số đếm thực tế.");
  }

  const rows = useMemo(() => {
    if (!d) return [];
    return d.lines.filter((l) => {
      const c = draft[l.variantId]?.counted ?? "";
      if (filter === "uncounted") return c.trim() === "";
      if (filter === "diff") return c.trim() !== "" && Number(c) !== l.systemQty;
      return true;
    });
  }, [d, draft, filter]);

  if (!d) return msg ? <Notice msg={msg} /> : <Loading />;
  const s = d.summary;

  return (
    <main className="space-y-5">
      <Link href="/inventory/stocktakes" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Danh sách phiếu kiểm
      </Link>
      <PageHeader
        title={`Phiếu kiểm ${s.code}`}
        subtitle={`${s.warehouseName} · tạo ${formatDateTime(s.createdAt)}${s.createdByName ? ` bởi ${s.createdByName}` : ""}${s.balancedAt ? ` · cân bằng ${formatDateTime(s.balancedAt)}` : ""}`}
        actions={<span className="rounded border border-[var(--border-subtle)] bg-white px-2 py-1 text-xs font-medium">{STOCKTAKE_STATUS_LABELS[s.status]}</span>}
      />
      <StockTabs />
      <Notice msg={msg} />
      <Card>
        {editable && (
          <div className="mb-4 grid gap-3 md:grid-cols-[1fr_auto]">
            <VariantPicker onPick={(v) => void scan(v)} placeholder="Quét mã vạch để đếm (mỗi lần quét +1) hoặc thêm sản phẩm" />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnGhost} disabled={busy || !dirty} onClick={() => void run(() => stockApi.saveCounts(s.id, { lines: payload() }), "Đã lưu số đếm.")}>
                <Save className="h-4 w-4" aria-hidden="true" /> Lưu nháp
              </button>
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => void balance()}>
                <Scale className="h-4 w-4" aria-hidden="true" /> Cân bằng kho
              </button>
              <button type="button" className={`${btnGhost} text-[var(--status-danger)]`} disabled={busy} onClick={() => void run(() => stockApi.cancelStocktake(s.id), "Đã hủy phiếu.")}>
                <XCircle className="h-4 w-4" aria-hidden="true" /> Hủy
              </button>
            </div>
          </div>
        )}
        <div className="mb-3 flex flex-wrap gap-1 text-sm">
          {([["all", `Tất cả (${d.lines.length})`], ["uncounted", "Chưa đếm"], ["diff", "Có chênh lệch"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
              className={`rounded px-3 py-1.5 ${filter === k ? "bg-[var(--brand-primary)] text-white" : "bg-[var(--bg-page)] text-[var(--text-secondary)]"}`}>{label}</button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead className="border-b border-[var(--border-subtle)]">
              <tr>
                <th className={thCls}>Sản phẩm</th>
                <th className={`${thCls} text-right`}>Tồn hệ thống</th>
                <th className={thCls}>Thực tế</th>
                <th className={`${thCls} text-right`}>Chênh lệch</th>
                <th className={thCls}>Lý do</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">{d.lines.length === 0 ? "Chưa có sản phẩm. Quét mã vạch để bắt đầu đếm." : "Không có dòng nào khớp bộ lọc."}</td></tr>}
              {rows.map((l) => {
                const x = draft[l.variantId] ?? { counted: "", reason: "" };
                const diff = x.counted.trim() === "" ? null : (Number.parseInt(x.counted, 10) || 0) - l.systemQty;
                return (
                  <tr key={l.id} className="border-b border-[var(--border-subtle)] last:border-0">
                    <td className={tdCls}><div className="font-medium">{l.productName}</div><div className="text-xs text-[var(--text-secondary)]">{l.sku}{l.variantLabel ? ` · ${l.variantLabel}` : ""}</div></td>
                    <td className={`${tdCls} text-right`}>{l.systemQty}</td>
                    <td className={tdCls}>
                      {editable ? (
                        <input type="number" min={0} aria-label={`Số đếm ${l.sku}`} className={`${inputCls} w-24`} value={x.counted}
                          onChange={(e) => { setDraft((dd) => ({ ...dd, [l.variantId]: { ...x, counted: e.target.value } })); setDirty(true); }} />
                      ) : (l.countedQty ?? "—")}
                    </td>
                    <td className={`${tdCls} text-right font-semibold ${diff === null || diff === 0 ? "" : diff < 0 ? "text-[var(--status-danger)]" : "text-emerald-700"}`}>
                      {diff === null ? "—" : diff > 0 ? `+${diff}` : diff}
                    </td>
                    <td className={tdCls}>
                      {editable ? (
                        <input aria-label={`Lý do ${l.sku}`} className={inputCls} value={x.reason} placeholder="VD: hàng hỏng, mất"
                          onChange={(e) => { setDraft((dd) => ({ ...dd, [l.variantId]: { ...x, reason: e.target.value } })); setDirty(true); }} />
                      ) : (l.reason ?? "—")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {editable && <p className="mt-3 text-xs text-[var(--text-secondary)]">Dòng để trống ô &quot;Thực tế&quot; sẽ không bị điều chỉnh. Khi cân bằng, hệ thống so với tồn tại thời điểm bấm nút.</p>}
      </Card>
    </main>
  );
}
