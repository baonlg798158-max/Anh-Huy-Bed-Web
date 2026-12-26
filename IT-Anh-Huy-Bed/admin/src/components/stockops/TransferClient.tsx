"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, PackageCheck, Trash2, Truck, XCircle } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { stockOpsApi, TRANSFER_STATUS, type TransferDetail, type WarehouseRow } from "@/lib/stock-ops-api";
import VariantPicker from "@/components/stock/VariantPicker";
import { Card, Field, Loading, Notice, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

type Row = { variantId: number; sku: string; productName: string; variantLabel: string | null; quantity: string; available?: number };

export default function TransferClient({ id }: { id?: number }) {
  const router = useRouter();
  const [d, setD] = useState<TransferDetail | null>(null);
  const [whs, setWhs] = useState<WarehouseRow[]>([]);
  const [from, setFrom] = useState<number | "">("");
  const [to, setTo] = useState<number | "">("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (r: TransferDetail) => {
    setD(r);
    setFrom(r.summary.fromWarehouseId);
    setTo(r.summary.toWarehouseId);
    setNote(r.note ?? "");
    setRows(r.lines.map((l) => ({ variantId: l.variantId, sku: l.sku, productName: l.productName, variantLabel: l.variantLabel, quantity: String(l.quantity), available: l.availableAtSource })));
  };
  const load = useCallback(async () => {
    if (!id) return;
    try { apply(await stockOpsApi.transfer(id)); } catch (e) { setMsg({ ok: false, text: errText(e, "Không tải được phiếu chuyển kho.") }); }
  }, [id]);
  useEffect(() => {
    stockOpsApi.warehouses().then((w) => {
      const act = w.filter((x) => x.active);
      setWhs(act);
      if (!id && act.length >= 2) { setFrom(act[0].id); setTo(act[1].id); }
    }).catch(() => undefined);
    void load();
  }, [id, load]);

  const editable = !id || d?.summary.status === "DRAFT";
  const input = () => ({ fromWarehouseId: Number(from), toWarehouseId: Number(to), note: note.trim() || null,
    lines: rows.map((r) => ({ variantId: r.variantId, quantity: Number(r.quantity || 0) })) });

  async function run(fn: () => Promise<TransferDetail>, ok: string, go = false) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (go) { router.push(`/inventory/transfers/${r.summary.id}`); return; }
      apply(r);
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Thao tác không thành công.") });
    } finally {
      setBusy(false);
    }
  }

  if (id && !d) return msg ? <Notice msg={msg} /> : <Loading />;
  const st = d ? TRANSFER_STATUS[d.summary.status] : null;

  return (
    <main className="space-y-5">
      <Link href="/inventory/transfers" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline"><ArrowLeft className="h-4 w-4" /> Chuyển kho</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold">{d ? `Phiếu chuyển ${d.summary.code}` : "Tạo phiếu chuyển kho"}</h1>
          {st && <span className={`rounded border px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!id && <>
            <button className={btnGhost} disabled={busy} onClick={() => void run(() => stockOpsApi.createTransfer(input(), false), "", true)}>Lưu nháp</button>
            <button className={btnPrimary} disabled={busy} onClick={() => void run(() => stockOpsApi.createTransfer(input(), true), "", true)}><Truck className="h-4 w-4" /> Tạo và chuyển hàng</button>
          </>}
          {d?.summary.status === "DRAFT" && <>
            <button className={btnGhost} disabled={busy} onClick={() => void run(() => stockOpsApi.updateTransfer(d.summary.id, input()), "Đã lưu phiếu.")}>Lưu</button>
            <button className={btnPrimary} disabled={busy} onClick={() => void run(async () => { await stockOpsApi.updateTransfer(d.summary.id, input()); return stockOpsApi.transferAction(d.summary.id, "ship"); }, "Đã xuất hàng khỏi kho chuyển.")}><Truck className="h-4 w-4" /> Chuyển hàng</button>
          </>}
          {d?.summary.status === "SHIPPING" && (
            <button className={btnPrimary} disabled={busy} onClick={() => void run(() => stockOpsApi.transferAction(d.summary.id, "receive"), "Kho nhận đã nhập hàng.")}><PackageCheck className="h-4 w-4" /> Nhận hàng</button>
          )}
          {d && (d.summary.status === "DRAFT" || d.summary.status === "SHIPPING") && (
            <button className={`${btnGhost} text-red-600`} disabled={busy} onClick={() => {
              if (window.confirm(d.summary.status === "SHIPPING" ? "Hủy phiếu? Hàng sẽ được trả về kho chuyển." : "Hủy phiếu nháp?")) void run(() => stockOpsApi.transferAction(d.summary.id, "cancel"), "Đã hủy phiếu.");
            }}><XCircle className="h-4 w-4" /> Hủy phiếu</button>
          )}
        </div>
      </div>
      <Notice msg={msg} />
      {whs.length < 2 && !id && (
        <Notice msg={{ ok: false, text: "Cần ít nhất 2 kho đang dùng để chuyển. Thêm kho ở mục Vị trí lưu kho → Kho hàng." }} />
      )}
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title="Sản phẩm chuyển">
          {editable && (
            <div className="mb-3 max-w-xl">
              <VariantPicker onPick={(h) => setRows((rs) => rs.some((r) => r.variantId === h.variantId)
                ? rs.map((r) => (r.variantId === h.variantId ? { ...r, quantity: String(Number(r.quantity || 0) + 1) } : r))
                : [...rs, { variantId: h.variantId, sku: h.sku, productName: h.productName, variantLabel: [h.sizeLabel, h.colorLabel].filter(Boolean).join(" · ") || null, quantity: "1" }])} />
            </div>
          )}
          {rows.length === 0 ? <p className="py-6 text-center text-sm text-[var(--text-secondary)]">Quét mã vạch hoặc tìm sản phẩm để thêm.</p> : (
            <table className="w-full text-sm">
              <thead><tr><th className={thCls}>Sản phẩm</th>{d && <th className={`${thCls} text-right`}>Tồn kho chuyển</th>}<th className={`${thCls} text-right`}>SL chuyển</th>{editable && <th className={thCls}><span className="sr-only">Xóa</span></th>}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.variantId}>
                    <td className={tdCls}><div className="font-medium">{r.productName}</div><div className="text-xs text-[var(--text-secondary)]">{r.sku}{r.variantLabel ? ` · ${r.variantLabel}` : ""}</div></td>
                    {d && <td className={`${tdCls} text-right`}>{r.available ?? "—"}</td>}
                    <td className={`${tdCls} text-right`}>
                      {editable ? (
                        <input aria-label={`Số lượng ${r.sku}`} inputMode="numeric" className={`${inputCls} w-24! text-right`} value={r.quantity}
                          onChange={(e) => setRows((rs) => rs.map((x) => (x.variantId === r.variantId ? { ...x, quantity: e.target.value.replace(/\D/g, "") } : x)))} />
                      ) : r.quantity}
                    </td>
                    {editable && <td className={tdCls}><button aria-label={`Xóa ${r.sku}`} className="p-1 text-red-600" onClick={() => setRows((rs) => rs.filter((x) => x.variantId !== r.variantId))}><Trash2 className="h-4 w-4" /></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <aside className="space-y-4">
          <Card title="Thông tin phiếu">
            <div className="space-y-3">
              <Field label="Kho chuyển">
                <select className={inputCls} value={from} disabled={!editable} onChange={(e) => setFrom(Number(e.target.value))}>
                  <option value="">Chọn kho</option>
                  {whs.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.branchName})</option>)}
                  {d && !whs.some((w) => w.id === d.summary.fromWarehouseId) && <option value={d.summary.fromWarehouseId}>{d.summary.fromName}</option>}
                </select>
              </Field>
              <div className="flex justify-center text-[var(--text-secondary)]"><ArrowRight className="h-4 w-4 rotate-90" /></div>
              <Field label="Kho nhận">
                <select className={inputCls} value={to} disabled={!editable} onChange={(e) => setTo(Number(e.target.value))}>
                  <option value="">Chọn kho</option>
                  {whs.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.branchName})</option>)}
                  {d && !whs.some((w) => w.id === d.summary.toWarehouseId) && <option value={d.summary.toWarehouseId}>{d.summary.toName}</option>}
                </select>
              </Field>
              <Field label="Ghi chú"><textarea className={`${inputCls} h-20 py-2`} disabled={!editable} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              {d && (
                <dl className="space-y-1 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
                  <div>Tạo {formatDateTime(d.summary.createdAt)}{d.createdByName ? ` bởi ${d.createdByName}` : ""}</div>
                  {d.summary.shippedAt && <div>Xuất kho {formatDateTime(d.summary.shippedAt)}</div>}
                  {d.summary.receivedAt && <div>Nhận hàng {formatDateTime(d.summary.receivedAt)}</div>}
                </dl>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </main>
  );
}
