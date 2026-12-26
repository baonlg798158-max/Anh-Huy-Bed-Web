"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, Settings2, X } from "lucide-react";
import { Card, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { opsApi, type Carrier } from "@/lib/ops-api";
import { shippingApi, type ReturnOverview, type ScanResult } from "@/lib/shipping-api";

type Mode = "RESTOCK" | "NO_RESTOCK";
interface Prefs { batch: boolean; autoRefund: boolean; showOverview: boolean; mode: Mode }
const DEFAULT: Prefs = { batch: false, autoRefund: false, showOverview: true, mode: "RESTOCK" };
const KEY = "admin.scanReturns.prefs";
const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

interface Row { at: string; code: string; ok: boolean; text: string; orderCode?: string }

/** Sapo "Quét nhận hàng hoàn": receive parcels the carrier brings back, put them back in stock (or not) and optionally refund. */
export default function ScanReturnsPage() {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT);
  const [draft, setDraft] = useState<Prefs>(DEFAULT);
  const [showSettings, setShowSettings] = useState(false);
  const [days, setDays] = useState(7);
  const [carrier, setCarrier] = useState("");
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [ov, setOv] = useState<ReturnOverview | null>(null);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<ScanResult | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { const p = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; setPrefs(p); setDraft(p); } catch { /* keep defaults */ }
    opsApi.carriers().then((c) => setCarriers(c.filter((x) => x.active))).catch(() => undefined);
  }, []);
  const loadOv = useCallback(() => {
    shippingApi.returnsOverview(day(new Date(Date.now() - (days - 1) * 86400000)), day(new Date()), carrier || undefined).then(setOv).catch(() => setOv(null));
  }, [days, carrier]);
  useEffect(loadOv, [loadOv]);

  const log = (r: Omit<Row, "at">) => setRows((x) => [{ ...r, at: new Date().toISOString() }, ...x].slice(0, 500));

  async function receive(c: string) {
    try {
      const r = await shippingApi.receiveReturn({ code: c, mode: prefs.mode, autoRefund: prefs.autoRefund });
      log({ code: c, ok: true, orderCode: r.orderCode, text: `${r.message}${r.refundedVnd ? ` (${formatVnd(r.refundedVnd)})` : ""}` });
      loadOv();
    } catch (e) {
      log({ code: c, ok: false, text: errText(e, "Không nhận hoàn được") });
    }
  }

  async function scan() {
    const c = code.trim();
    setCode("");
    if (!c || busy) return;
    setBusy(true);
    try {
      if (prefs.batch) { await receive(c); return; }
      // Single mode: first scan shows the parcel, the second scan of the same code confirms.
      const same = pending && [pending.parcel.row.fulfillmentCode, pending.parcel.row.orderCode, pending.shipment?.trackingNumber].some((x) => x && x.toUpperCase() === c.toUpperCase());
      if (same) { await receive(c); setPending(null); return; }
      setPending(await shippingApi.lookup(c));
    } catch (e) {
      setPending(null);
      log({ code: c, ok: false, text: errText(e, "Không tìm thấy mã") });
    } finally { setBusy(false); ref.current?.focus(); }
  }

  function saveSettings() { setPrefs(draft); localStorage.setItem(KEY, JSON.stringify(draft)); setShowSettings(false); }
  const setMode = (mode: Mode) => { const p = { ...prefs, mode }; setPrefs(p); localStorage.setItem(KEY, JSON.stringify(p)); };

  return (
    <main className="space-y-4">
      <PageHeader title="Quét nhận hàng hoàn" subtitle="Quét mã đơn / mã vận đơn / mã kiện của hàng bị hoàn về để nhận lại vào kho."
        actions={<>
          <button type="button" className={btnGhost} onClick={() => { setDraft(prefs); setShowSettings(true); }}><Settings2 className="h-4 w-4" /> Cài đặt</button>
          <button type="button" className={btnGhost} onClick={() => { setRows([]); setPending(null); }}>Kết thúc phiên quét</button>
        </>} />

      {prefs.showOverview && (
        <Card title="Tổng quan đối soát">
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_220px]">
            <label className="block text-sm"><span className="mb-1 block">Ngày trả lại hàng</span>
              <select className={inputCls} value={days} onChange={(e) => setDays(Number(e.target.value))}>
                <option value={7}>7 ngày qua</option><option value={30}>30 ngày qua</option><option value={90}>90 ngày qua</option>
              </select>
            </label>
            <label className="block text-sm"><span className="mb-1 block">Đối tác vận chuyển</span>
              <select className={inputCls} value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                <option value="">Tất cả đối tác</option>
                {carriers.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </label>
            <div className="rounded bg-[var(--bg-page)] p-3">
              <div className="text-xs text-[var(--text-secondary)]">Số đơn hoàn đã nhận về kho</div>
              <div className="text-2xl font-semibold">{ov?.returnedInRange ?? "…"}</div>
            </div>
          </div>
          <p className="mt-3 text-sm">Đang hoàn, chưa nhận: <b>{ov?.stillReturning ?? 0}</b> đơn
            {ov && ov.waiting.length > 0 && <span className="text-[var(--text-secondary)]"> ({ov.waiting.slice(0, 5).map((s) => s.orderCode).join(", ")}{ov.waiting.length > 5 ? "…" : ""})</span>}</p>
        </Card>
      )}

      <Card title={prefs.batch ? "Chế độ quét hàng loạt" : "Chế độ quét từng đơn"}
        actions={<div className="flex flex-wrap items-center gap-3 text-sm"><span>Tùy chọn nhận hàng:</span>
          <label className="flex items-center gap-1"><input type="radio" checked={prefs.mode === "RESTOCK"} onChange={() => setMode("RESTOCK")} /> Nhập kho</label>
          <label className="flex items-center gap-1"><input type="radio" checked={prefs.mode === "NO_RESTOCK"} onChange={() => setMode("NO_RESTOCK")} /> Không nhập kho</label></div>}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
          <input ref={ref} autoFocus className={`${inputCls} pl-8 font-mono`} placeholder="Quét/nhập mã đơn hàng, mã vận đơn hoặc mã kiện hàng rồi Enter" value={code}
            onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void scan(); } }} />
        </div>
        {prefs.mode === "NO_RESTOCK" && <p className="mt-2 text-xs text-[var(--status-danger)]">Không nhập kho: hàng hoàn được ghi là hỏng/mất và bị trừ khỏi tồn kho.</p>}
        {pending && (
          <div className="mt-3 rounded border border-[var(--brand-primary)] p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span><b>Đơn {pending.parcel.row.orderCode}</b> · kiện {pending.parcel.row.fulfillmentCode} · {pending.parcel.row.customerName}</span>
              <span>{pending.shipment ? `${pending.shipment.carrierName} ${pending.shipment.trackingNumber ?? ""} · ${pending.shipment.statusLabel}` : "Chưa có vận đơn"}</span>
            </div>
            <ul className="mt-2 text-xs">{pending.parcel.lines.map((l) => <li key={l.sku}>{l.name} × {l.quantity}</li>)}</ul>
            <div className="mt-2 flex gap-2">
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => { const c = pending.parcel.row.orderCode; setPending(null); void receive(c); }}>Xác nhận nhận hàng</button>
              <button type="button" className={btnGhost} onClick={() => setPending(null)}>Bỏ qua</button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Hoặc quét lại mã lần 2 để xác nhận.</p>
          </div>
        )}
        <div className="mt-4 overflow-x-auto">
          {rows.length === 0 ? <p className="py-8 text-center text-sm text-[var(--text-secondary)]">Chưa có đơn nhận hàng hoàn nào được thêm.</p> : (
            <table className="w-full">
              <thead className="bg-slate-50"><tr><th className={thCls}>Thời gian</th><th className={thCls}>Mã quét</th><th className={thCls}>Kết quả</th></tr></thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rows.map((r, i) => <tr key={i}><td className={`${tdCls} text-xs`}>{formatDateTime(r.at)}</td><td className={`${tdCls} font-mono text-xs`}>{r.code}</td>
                  <td className={`${tdCls} ${r.ok ? "text-green-700" : "text-[var(--status-danger)]"}`}>{r.text}{r.orderCode && <> · <Link href={`/orders?q=${r.orderCode}`} className="underline">{r.orderCode}</Link></>}</td></tr>)}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Cài đặt quét">
          <div className="w-full max-w-md rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3"><h2 className="font-semibold">Cài đặt quét</h2>
              <button type="button" aria-label="Đóng" onClick={() => setShowSettings(false)}><X className="h-4 w-4" /></button></div>
            <div className="space-y-4 p-4 text-sm">
              <label className="flex gap-2"><input type="radio" checked={!draft.batch} onChange={() => setDraft({ ...draft, batch: false })} />
                <span><b>Quét từng đơn</b><span className="block text-[var(--text-secondary)]">Quét lần đầu để xem thông tin, quét lại mã lần thứ 2 để xác nhận.</span></span></label>
              <label className="flex gap-2"><input type="radio" checked={draft.batch} onChange={() => setDraft({ ...draft, batch: true })} />
                <span><b>Quét hàng loạt</b><span className="block text-[var(--text-secondary)]">Mỗi lần quét là nhận hàng hoàn ngay, phù hợp khi nhận nhiều kiện một lúc.</span></span></label>
              <label className="flex gap-2"><input type="checkbox" checked={draft.autoRefund} onChange={(e) => setDraft({ ...draft, autoRefund: e.target.checked })} />
                <span><b>Tự động hoàn tiền</b><span className="block text-[var(--text-secondary)]">Nếu khách đã trả tiền, tự ghi phiếu chi hoàn lại toàn bộ số đã thu vào Sổ quỹ (tiền mặt). Việc chuyển tiền thật cho khách vẫn làm bên ngoài.</span></span></label>
              <label className="flex gap-2"><input type="checkbox" checked={draft.showOverview} onChange={(e) => setDraft({ ...draft, showOverview: e.target.checked })} /> <b>Hiển thị khối tổng quan</b></label>
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] px-4 py-3">
              <button type="button" className={btnGhost} onClick={() => setShowSettings(false)}>Hủy</button>
              <button type="button" className={btnPrimary} onClick={saveSettings}>Lưu</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
