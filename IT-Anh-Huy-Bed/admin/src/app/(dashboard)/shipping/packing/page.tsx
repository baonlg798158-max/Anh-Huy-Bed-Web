"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PackageCheck, Printer, ScanLine, Search, Truck, X } from "lucide-react";
import ShippingTabs from "@/components/shipping/ShippingTabs";
import { Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDate, formatDateTime, formatVnd } from "@/lib/format";
import { shippingApi, type Counts, type PackStep, type QueueRow } from "@/lib/shipping-api";

const STEPS: { key: PackStep; label: string; hint: string }[] = [
  { key: "TO_PICK", label: "Chờ soạn hàng", hint: "Đơn đã xác nhận, chưa soạn. Chọn đơn rồi bấm “Bắt đầu soạn”." },
  { key: "PICKING", label: "Đang soạn & đóng gói", hint: "Mở từng phiếu, quét mã từng sản phẩm, chọn đơn vị vận chuyển rồi bấm “Đóng gói xong”." },
  { key: "PACKED", label: "Chờ bàn giao", hint: "Kiện đã đóng. In phiếu giao, rồi chọn các kiện cùng đơn vị vận chuyển để bàn giao cho shipper." },
];

export default function PackingPage() {
  const [step, setStep] = useState<PackStep>("TO_PICK");
  const [rows, setRows] = useState<QueueRow[] | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [handoverLink, setHandoverLink] = useState<{ id: number; code: string } | null>(null);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("step");
    if (s === "PICKING" || s === "PACKED" || s === "TO_PICK") setStep(s);
  }, []);

  const load = useCallback(async () => {
    setRows(null);
    try {
      const [r, c] = await Promise.all([shippingApi.queue(step, query), shippingApi.counts()]);
      setRows(r);
      setCounts(c);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được danh sách.") });
      setRows([]);
    }
  }, [step, query]);
  useEffect(() => { setSel([]); void load(); }, [load]);

  const keyOf = (r: QueueRow) => (step === "TO_PICK" ? r.orderId : r.fulfillmentId!);
  const allSel = rows !== null && rows.length > 0 && sel.length === rows.length;
  const selRows = useMemo(() => (rows ?? []).filter((r) => sel.includes(keyOf(r))), [rows, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const carriers = Array.from(new Set(selRows.map((r) => r.carrierCode)));

  async function startPicking() {
    setBusy(true);
    try {
      const r = await shippingApi.start(sel);
      setMsg({ ok: r.skipped.length === 0, text: `Đã mở ${r.started} phiếu soạn hàng.${r.skipped.length ? `\nBỏ qua: ${r.skipped.join("; ")}` : ""}` });
      setStep("PICKING");
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không bắt đầu soạn được.") });
    } finally {
      setBusy(false);
    }
  }

  async function printSlips() {
    const ids = sel.length ? sel : (rows ?? []).map((r) => r.fulfillmentId!).filter(Boolean);
    if (!ids.length) return;
    window.open(`/print/shipping?ids=${ids.join(",")}`, "_blank");
    await shippingApi.printed(ids).catch(() => undefined);
    void load();
  }

  async function handover() {
    if (carriers.length !== 1) {
      setMsg({ ok: false, text: "Chọn các kiện của cùng một đơn vị vận chuyển để bàn giao một lần." });
      return;
    }
    setBusy(true);
    try {
      const h = await shippingApi.handover({ fulfillmentIds: sel, carrierCode: carriers[0] ?? undefined, note: note.trim() || undefined });
      setHandoverLink({ id: h.handover.id, code: h.handover.code });
      setMsg({ ok: true, text: `Đã bàn giao ${h.shipments.length} kiện cho ${h.handover.carrierName} (biên bản ${h.handover.code}).` });
      setNote("");
      void load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không bàn giao được.") });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(r: QueueRow) {
    if (!r.fulfillmentId) return;
    const why = window.prompt(`Hủy phiếu ${r.fulfillmentCode}? Đơn sẽ quay lại “Chờ soạn hàng”. Lý do:`) ?? null;
    if (why === null) return;
    try {
      await shippingApi.cancel(r.fulfillmentId, why);
      setMsg({ ok: true, text: `Đã hủy phiếu ${r.fulfillmentCode}.` });
      void load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không hủy được.") });
    }
  }

  function search(e: FormEvent) {
    e.preventDefault();
    setQuery(q.trim());
  }

  const count = (k: PackStep) => (counts ? { TO_PICK: counts.toPick, PICKING: counts.picking, PACKED: counts.packed }[k] : null);

  return (
    <main className="space-y-4">
      <PageHeader title="Đóng gói & vận chuyển" subtitle="Soạn hàng, quét mã kiểm hàng, in phiếu giao và bàn giao cho đơn vị vận chuyển." />
      <ShippingTabs />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Bước đóng gói">
        {STEPS.map((s, i) => (
          <button key={s.key} type="button" role="tab" aria-selected={step === s.key} onClick={() => { setStep(s.key); setHandoverLink(null); }}
            className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm ring-1 ${step === s.key ? "bg-[var(--brand-primary)] text-white ring-[var(--brand-primary)]" : "bg-white ring-[var(--border-subtle)] hover:bg-slate-50"}`}>
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${step === s.key ? "bg-white/20" : "bg-slate-100"}`}>{i + 1}</span>
            {s.label}
            <span className={`rounded-full px-2 text-xs font-semibold tabular-nums ${step === s.key ? "bg-white/20" : "bg-slate-100"}`}>{count(s.key) ?? "…"}</span>
          </button>
        ))}
      </div>
      <p className="text-sm text-[var(--text-secondary)]">{STEPS.find((s) => s.key === step)?.hint}</p>

      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={search} className="flex gap-2">
          <label className="relative">
            <span className="sr-only">Tìm đơn</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} w-72! pl-8`} placeholder="Mã đơn, mã phiếu, tên, SĐT" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button type="submit" className={btnGhost}>Tìm</button>
        </form>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {step === "TO_PICK" && (
            <button type="button" className={btnPrimary} disabled={busy || sel.length === 0} onClick={() => void startPicking()}>
              <PackageCheck className="h-4 w-4" aria-hidden="true" /> Bắt đầu soạn ({sel.length})
            </button>
          )}
          {step === "PACKED" && (
            <>
              <button type="button" className={btnGhost} disabled={!rows?.length} onClick={() => void printSlips()}>
                <Printer className="h-4 w-4" aria-hidden="true" /> In phiếu giao{sel.length ? ` (${sel.length})` : " tất cả"}
              </button>
              <input className={`${inputCls} w-56!`} placeholder="Ghi chú bàn giao (tên shipper…)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú bàn giao" />
              <button type="button" className={btnPrimary} disabled={busy || sel.length === 0} onClick={() => void handover()}>
                <Truck className="h-4 w-4" aria-hidden="true" /> Bàn giao ({sel.length})
              </button>
            </>
          )}
        </div>
      </div>

      <Notice msg={msg} />
      {handoverLink && (
        <p className="text-sm">
          <Link className="text-[var(--brand-primary)] hover:underline" href={`/print/handover/${handoverLink.id}`} target="_blank">In biên bản bàn giao {handoverLink.code}</Link>
          {" · "}
          <Link className="text-[var(--brand-primary)] hover:underline" href="/shipping/shipments">Xem vận đơn</Link>
        </p>
      )}

      <div className="overflow-x-auto rounded-lg bg-white ring-1 ring-[var(--border-subtle)]">
        {rows === null ? <div className="p-6"><Loading /></div> : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-[var(--text-secondary)]">Không có đơn nào ở bước này.</p>
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className={`${thCls} w-10`}>
                  <input type="checkbox" aria-label="Chọn tất cả" checked={allSel} onChange={() => setSel(allSel ? [] : rows.map(keyOf))} />
                </th>
                {step !== "TO_PICK" && <th className={thCls}>Phiếu</th>}
                <th className={thCls}>Đơn hàng</th>
                <th className={thCls}>Người nhận</th>
                <th className={`${thCls} text-right`}>SL</th>
                <th className={`${thCls} text-right`}>{step === "TO_PICK" ? "Còn phải thu" : "Thu hộ (COD)"}</th>
                {step === "PACKED" && <th className={thCls}>Vận chuyển</th>}
                <th className={thCls}>{step === "TO_PICK" ? "Hẹn giao" : step === "PACKED" ? "Đã in" : "Ngày đặt"}</th>
                <th className={`${thCls} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((r) => {
                const k = keyOf(r);
                return (
                  <tr key={k} className={sel.includes(k) ? "bg-sky-50/50" : "hover:bg-slate-50"}>
                    <td className={tdCls}><input type="checkbox" aria-label={`Chọn ${r.orderCode}`} checked={sel.includes(k)} onChange={() => setSel(sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k])} /></td>
                    {step !== "TO_PICK" && <td className={`${tdCls} font-mono text-xs`}>{r.fulfillmentCode}{r.scanVerified && <div className="font-sans text-[10px] text-emerald-700">Đã quét kiểm</div>}</td>}
                    <td className={tdCls}><Link href={`/orders/${r.orderId}`} className="font-mono text-xs font-semibold text-[var(--brand-primary)] hover:underline">{r.orderCode}</Link><div className="text-[11px] text-[var(--text-secondary)]">{formatDateTime(r.createdAt)}</div></td>
                    <td className={`${tdCls} max-w-[280px]`}><div className="font-medium">{r.customerName} · {r.customerPhone}</div><div className="text-xs text-[var(--text-secondary)]">{r.shippingAddress}</div></td>
                    <td className={`${tdCls} text-right tabular-nums`}>{r.itemCount}</td>
                    <td className={`${tdCls} whitespace-nowrap text-right tabular-nums`}>{formatVnd(step === "TO_PICK" || step === "PICKING" ? r.dueVnd : r.codAmountVnd)}</td>
                    {step === "PACKED" && <td className={tdCls}><div className="font-medium">{r.carrierCode}</div><div className="font-mono text-[11px] text-[var(--text-secondary)]">{r.trackingNumber ?? "Chưa có mã vận đơn"}</div></td>}
                    <td className={`${tdCls} whitespace-nowrap text-xs`}>
                      {step === "TO_PICK" ? (r.deliveryDate ? formatDate(r.deliveryDate) : "—") : step === "PACKED" ? (r.printedAt ? formatDateTime(r.printedAt) : <span className="text-amber-700">Chưa in</span>) : formatDate(r.createdAt)}
                    </td>
                    <td className={`${tdCls} whitespace-nowrap text-right`}>
                      {step === "PICKING" && (
                        <Link href={`/shipping/packing/${r.fulfillmentId}`} className="inline-flex h-8 items-center gap-1 rounded bg-[var(--brand-primary)] px-2.5 text-xs font-medium text-white">
                          <ScanLine className="h-3.5 w-3.5" aria-hidden="true" /> Quét & đóng gói
                        </Link>
                      )}
                      {step !== "TO_PICK" && (
                        <button type="button" onClick={() => void cancel(r)} className="ml-1 inline-flex h-8 items-center gap-1 rounded px-2 text-xs text-[var(--text-secondary)] ring-1 ring-[var(--border-subtle)] hover:text-red-700" aria-label={`Hủy phiếu ${r.fulfillmentCode}`}>
                          <X className="h-3.5 w-3.5" aria-hidden="true" /> Hủy phiếu
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
