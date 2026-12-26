"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import { formatVnd } from "@/lib/format";
import { opsApi, type ReturnableLine } from "@/lib/ops-api";
import type { OrderDetailDto } from "@/lib/types";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const REASONS = ["Hàng lỗi / hư hỏng", "Giao sai mẫu, sai kích thước", "Khách đổi ý", "Đổi sang sản phẩm khác", "Khác"];

interface Pick {
  quantity: number;
  restock: boolean;
  conditionNote: string;
}

export default function CreateReturnClient() {
  const router = useRouter();
  const orderId = Number(useSearchParams().get("orderId") ?? 0);
  const [order, setOrder] = useState<OrderDetailDto | null>(null);
  const [lines, setLines] = useState<ReturnableLine[] | null>(null);
  const [picks, setPicks] = useState<Record<number, Pick>>({});
  const [reason, setReason] = useState(REASONS[0]);
  const [otherReason, setOtherReason] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    Promise.all([adminApi.getOrder(orderId), opsApi.returnable(orderId)])
      .then(([o, l]) => {
        setOrder(o);
        setLines(l);
        setPicks(Object.fromEntries(l.map((x) => [x.orderLineId, { quantity: 0, restock: true, conditionNote: "" }])));
      })
      .catch((e) => {
        setMsg({ ok: false, text: errText(e, "Không tải được đơn hàng.") });
        setLines([]);
      });
  }, [orderId]);

  const value = useMemo(
    () => (lines ?? []).reduce((sum, l) => sum + (picks[l.orderLineId]?.quantity ?? 0) * l.unitRefundVnd, 0),
    [lines, picks]
  );

  function setPick(id: number, patch: Partial<Pick>) {
    setPicks((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
  }

  async function submit() {
    setMsg(null);
    const items = (lines ?? [])
      .filter((l) => (picks[l.orderLineId]?.quantity ?? 0) > 0)
      .map((l) => ({ orderLineId: l.orderLineId, quantity: picks[l.orderLineId].quantity, restock: picks[l.orderLineId].restock, conditionNote: picks[l.orderLineId].conditionNote.trim() || null }));
    if (items.length === 0) return setMsg({ ok: false, text: "Nhập số lượng trả cho ít nhất một sản phẩm." });
    const finalReason = reason === "Khác" ? otherReason.trim() : reason;
    if (!finalReason) return setMsg({ ok: false, text: "Nhập lý do trả hàng." });
    setSaving(true);
    try {
      const r = await opsApi.createReturn({ orderId, reason: finalReason, note: note.trim() || null, items });
      router.push(`/returns/${r.summary.id}`);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tạo được phiếu trả.") });
      setSaving(false);
    }
  }

  if (!orderId) return <Notice msg={{ ok: false, text: "Thiếu đơn hàng. Hãy mở một đơn rồi bấm \"Tạo phiếu trả hàng\"." }} />;

  return (
    <main className="space-y-5">
      <Link href={`/orders/${orderId}`} className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Quay lại đơn
      </Link>
      <PageHeader title={`Tạo phiếu trả hàng${order ? ` cho đơn ${order.orderCode}` : ""}`} subtitle={order ? `${order.customerName} · ${order.customerPhone}` : undefined} />
      {lines === null ? (
        <Loading />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Card title="Sản phẩm trả lại">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className={thCls}>Sản phẩm</th>
                    <th className={thCls}>Đã mua</th>
                    <th className={thCls}>Còn trả được</th>
                    <th className={thCls}>SL trả</th>
                    <th className={thCls}>Nhập lại kho</th>
                    <th className={thCls}>Tình trạng</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const p = picks[l.orderLineId];
                    return (
                      <tr key={l.orderLineId} className="border-b border-[var(--border-subtle)] last:border-0">
                        <td className={tdCls}>
                          <div className="font-medium">{l.name}</div>
                          <div className="text-xs text-[var(--text-secondary)]">{l.sku} · {formatVnd(l.unitRefundVnd)}/sp</div>
                        </td>
                        <td className={tdCls}>{l.ordered}</td>
                        <td className={tdCls}>{l.returnable}</td>
                        <td className={tdCls}>
                          <input
                            type="number"
                            min={0}
                            max={l.returnable}
                            disabled={l.returnable === 0}
                            aria-label={`Số lượng trả ${l.sku}`}
                            className={`${inputCls} w-20`}
                            value={p?.quantity ?? 0}
                            onChange={(e) => setPick(l.orderLineId, { quantity: Math.min(l.returnable, Math.max(0, Number.parseInt(e.target.value, 10) || 0)) })}
                          />
                        </td>
                        <td className={tdCls}>
                          <label className="inline-flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={p?.restock ?? true} onChange={(e) => setPick(l.orderLineId, { restock: e.target.checked })} />
                            {p?.restock ? "Nhập lại" : "Hủy hàng"}
                          </label>
                        </td>
                        <td className={tdCls}>
                          <input className={inputCls} aria-label={`Tình trạng ${l.sku}`} placeholder="VD: rách vỏ, còn mới" value={p?.conditionNote ?? ""}
                            onChange={(e) => setPick(l.orderLineId, { conditionNote: e.target.value })} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <aside className="space-y-4">
            <Card title="Thông tin phiếu">
              <div className="space-y-3">
                <Field label="Lý do trả">
                  <select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>
                    {REASONS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </Field>
                {reason === "Khác" && (
                  <Field label="Lý do cụ thể">
                    <input className={inputCls} value={otherReason} onChange={(e) => setOtherReason(e.target.value)} />
                  </Field>
                )}
                <Field label="Ghi chú">
                  <textarea className={`${inputCls} h-20 py-2`} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <div className="flex justify-between border-t border-[var(--border-subtle)] pt-3 text-sm font-semibold">
                  <span>Giá trị hàng trả</span><span>{formatVnd(value)}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">Hoàn tiền làm ở bước sau, khi đã nhận hàng về. Số tiền hoàn tối đa bằng giá trị hàng trả.</p>
                <Notice msg={msg} />
                <button type="button" className={`${btnPrimary} w-full`} disabled={saving} onClick={() => void submit()}>
                  {saving ? "Đang tạo..." : "Tạo phiếu trả"}
                </button>
                <Link href={`/orders/${orderId}`} className={`${btnGhost} w-full`}>Hủy</Link>
              </div>
            </Card>
          </aside>
        </div>
      )}
    </main>
  );
}
