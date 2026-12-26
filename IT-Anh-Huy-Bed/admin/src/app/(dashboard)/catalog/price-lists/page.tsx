"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Plus, Search, Upload } from "lucide-react";
import { formatDateTime, formatVnd } from "@/lib/format";
import { saveFile } from "@/lib/product-file-api";
import { ADJUST_LABELS, SCOPE_LABELS, pricebookApi, type PriceBook, type PriceScope } from "@/lib/pricebook-api";
import PriceImportDialog from "@/components/pricing/PriceImportDialog";
import { Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const TABS: ("" | Exclude<PriceScope, "ALL">)[] = ["", "BRANCH", "GROUP", "CHANNEL"];

function adjustText(b: PriceBook) {
  if (b.adjustType === "NONE") return "Chỉ giá riêng";
  const v = b.adjustType.endsWith("PERCENT") ? `${b.adjustValue}%` : formatVnd(b.adjustValue);
  return `${b.adjustType.startsWith("DECREASE") ? "Giảm" : "Tăng"} ${v}${b.rounding ? `, làm tròn ${formatVnd(b.rounding)}` : ""}`;
}

export default function PriceListsPage() {
  const router = useRouter();
  const [list, setList] = useState<PriceBook[] | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("");
  const [q, setQ] = useState("");
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await pricebookApi.list());
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được bảng giá.") });
      setList([]);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (list ?? []).filter((b) => (!tab || b.scopeType === tab) &&
      (!term || b.name.toLowerCase().includes(term) || b.code.toLowerCase().includes(term)));
  }, [list, tab, q]);

  async function exportAll() {
    setMsg(null);
    try {
      saveFile(await pricebookApi.export());
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không xuất được file.") });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bảng giá"
        subtitle="Giá riêng theo chi nhánh, nhóm khách hoặc kênh bán. Khi nhiều bảng giá cùng khớp một đơn, khách được giá thấp nhất."
        actions={
          <>
            <button className={btnGhost} onClick={() => void exportAll()}><Download className="h-4 w-4" /> Xuất file</button>
            <button className={btnGhost} onClick={() => setImporting(true)}><Upload className="h-4 w-4" /> Nhập file</button>
            <Link href="/catalog/price-lists/new" className={btnPrimary}><Plus className="h-4 w-4" /> Thêm bảng giá</Link>
          </>
        }
      />
      <Notice msg={msg} />
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] px-3" role="tablist">
          {TABS.map((t) => (
            <button key={t || "ALL"} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium ${tab === t ? "border-[var(--brand-primary)] text-[var(--brand-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
              {t ? SCOPE_LABELS[t] : "Tất cả bảng giá"}
            </button>
          ))}
        </div>
        <div className="p-3">
          <label className="relative block max-w-md">
            <span className="sr-only">Tìm bảng giá</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} pl-8`} placeholder="Tìm theo mã hoặc tên bảng giá" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {list === null ? (
          <div className="p-6"><Loading /></div>
        ) : rows.length === 0 ? (
          <p className="px-4 pb-10 pt-6 text-center text-sm text-[var(--text-secondary)]">
            {list.length ? "Không có bảng giá khớp bộ lọc." : "Chưa có bảng giá nào. Bấm Thêm bảng giá để tạo."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={thCls}>Mã</th>
                  <th className={thCls}>Tên bảng giá</th>
                  <th className={thCls}>Áp dụng</th>
                  <th className={thCls}>Điều chỉnh giá</th>
                  <th className={thCls}>Giá riêng</th>
                  <th className={thCls}>Cập nhật</th>
                  <th className={thCls}>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} className="cursor-pointer hover:bg-[var(--bg-page)]" onClick={() => router.push(`/catalog/price-lists/${b.id}`)}>
                    <td className={`${tdCls} font-mono text-[var(--brand-primary)]`}>{b.code}</td>
                    <td className={`${tdCls} font-medium`}>{b.name}</td>
                    <td className={tdCls}>
                      <div>{b.scopeType === "ALL" ? "Tất cả đơn hàng" : SCOPE_LABELS[b.scopeType]}</div>
                      {b.targetLabels.length > 0 && <div className="text-xs text-[var(--text-secondary)]">{b.targetLabels.join(", ")}</div>}
                    </td>
                    <td className={tdCls} title={ADJUST_LABELS[b.adjustType]}>{adjustText(b)}</td>
                    <td className={`${tdCls} tabular-nums`}>{b.priceCount} phiên bản</td>
                    <td className={`${tdCls} text-xs`}>{formatDateTime(b.updatedAt)}</td>
                    <td className={tdCls}>
                      <span className={`inline-block rounded border px-2 py-0.5 text-xs ${b.active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
                        {b.active ? "Đang áp dụng" : "Ngừng áp dụng"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {importing && <PriceImportDialog onClose={() => setImporting(false)} onDone={() => void load()} />}
    </div>
  );
}
