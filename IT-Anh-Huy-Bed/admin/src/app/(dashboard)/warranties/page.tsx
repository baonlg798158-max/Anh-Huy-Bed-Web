"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { formatDate, formatDateTime } from "@/lib/format";
import { opsApi, type Warranty, type WarrantyClaim } from "@/lib/ops-api";
import { Card, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

const CLAIM_LABEL: Record<WarrantyClaim["status"], string> = { OPEN: "Mới tiếp nhận", IN_PROGRESS: "Đang xử lý", RESOLVED: "Đã xong", REJECTED: "Từ chối" };

/** Warranties are issued automatically when an order is completed (per product warranty months). */
export default function WarrantiesPage() {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Warranty[] | null>(null);
  const [issue, setIssue] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async (term?: string) => {
    try {
      setList(await opsApi.warranties(term));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được phiếu bảo hành.") });
      setList([]);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function addClaim(w: Warranty) {
    const text = (issue[w.id] ?? "").trim();
    if (!text) return;
    try {
      await opsApi.addClaim(w.id, text);
      setIssue({ ...issue, [w.id]: "" });
      await load(q);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tạo được yêu cầu.") });
    }
  }

  async function updateClaim(c: WarrantyClaim, status: WarrantyClaim["status"]) {
    const resolution = status === "RESOLVED" || status === "REJECTED" ? window.prompt("Kết quả xử lý:", c.resolution ?? "") ?? "" : c.resolution ?? "";
    try {
      await opsApi.updateClaim(c.id, status, resolution);
      await load(q);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không cập nhật được.") });
    }
  }

  return (
    <main className="space-y-5">
      <PageHeader title="Bảo hành" subtitle="Phiếu bảo hành tự tạo khi đơn hoàn thành. Khách tự tra cứu trên website bằng SĐT + mã đơn." />
      <Notice msg={msg} />
      <form className="flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); void load(q.trim()); }}>
        <input className={inputCls} placeholder="SĐT, mã đơn, mã bảo hành, tên khách" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm bảo hành" />
        <button type="submit" className={btnPrimary}><Search className="h-4 w-4" /> Tìm</button>
      </form>
      {list === null ? <Loading /> : list.length === 0 ? (
        <Card><p className="text-sm text-[var(--text-secondary)]">Không có phiếu bảo hành nào.</p></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((w) => (
            <Card key={w.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-mono text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-[var(--brand-primary)]" />{w.warrantyCode}</div>
                  <div className="mt-1 text-sm font-medium">{w.productName}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{w.sku} · Đơn {w.orderCode}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{w.customerName} · {w.customerPhone}</div>
                </div>
                <div className="text-right text-xs">
                  <span className={`rounded px-2 py-0.5 font-medium ${w.expired || w.status === "VOID" ? "bg-slate-100 text-slate-600" : "bg-green-50 text-green-700"}`}>
                    {w.status === "VOID" ? "Đã hủy" : w.expired ? "Hết hạn" : "Còn hạn"}
                  </span>
                  <div className="mt-1">{formatDate(w.startsOn)} → {formatDate(w.endsOn)}</div>
                </div>
              </div>
              {w.claims.length > 0 && (
                <ul className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  {w.claims.map((c) => (
                    <li key={c.id} className="text-xs">
                      <div className="flex justify-between gap-2"><span className="font-medium">{c.issue}</span><span>{CLAIM_LABEL[c.status]}</span></div>
                      {c.resolution && <div className="text-[var(--text-secondary)]">KQ: {c.resolution}</div>}
                      <div className="text-[var(--text-secondary)]">{formatDateTime(c.createdAt)}</div>
                      {(c.status === "OPEN" || c.status === "IN_PROGRESS") && (
                        <div className="mt-1 flex gap-1">
                          {c.status === "OPEN" && <button type="button" className={`${btnGhost} h-7 text-xs`} onClick={() => void updateClaim(c, "IN_PROGRESS")}>Đang xử lý</button>}
                          <button type="button" className={`${btnGhost} h-7 text-xs`} onClick={() => void updateClaim(c, "RESOLVED")}>Đã xong</button>
                          <button type="button" className={`${btnGhost} h-7 text-xs`} onClick={() => void updateClaim(c, "REJECTED")}>Từ chối</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex gap-2">
                <input className={`${inputCls} h-8 text-xs`} placeholder="Tiếp nhận yêu cầu bảo hành mới: mô tả lỗi" value={issue[w.id] ?? ""} onChange={(e) => setIssue({ ...issue, [w.id]: e.target.value })} />
                <button type="button" className={`${btnPrimary} h-8 text-xs`} onClick={() => void addClaim(w)}>Tiếp nhận</button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
