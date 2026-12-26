"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { formatVnd } from "@/lib/format";
import { opsApi, type Carrier, type ShippingRate } from "@/lib/ops-api";
import ShippingTabs from "@/components/shipping/ShippingTabs";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

type RateForm = { id: number | null; name: string; carrierId: string; province: string; minOrderVnd: string; feeVnd: string; sortOrder: string; active: boolean };
const EMPTY_RATE: RateForm = { id: null, name: "", carrierId: "", province: "", minOrderVnd: "0", feeVnd: "0", sortOrder: "0", active: true };
type CarrierForm = { id: number | null; code: string; name: string; trackingUrlTemplate: string; active: boolean; note: string };

const digits = (s: string) => Number.parseInt(s.replace(/\D/g, ""), 10) || 0;

export default function ShippingPage() {
  const [carriers, setCarriers] = useState<Carrier[] | null>(null);
  const [rates, setRates] = useState<ShippingRate[]>([]);
  const [rateForm, setRateForm] = useState<RateForm | null>(null);
  const [carrierForm, setCarrierForm] = useState<CarrierForm | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, r] = await Promise.all([opsApi.carriers(), opsApi.rates()]);
      setCarriers(c);
      setRates(r);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được cấu hình vận chuyển.") });
      setCarriers([]);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function saveRate() {
    if (!rateForm) return;
    try {
      await opsApi.saveRate(rateForm.id, {
        name: rateForm.name.trim(), carrierId: rateForm.carrierId ? Number(rateForm.carrierId) : null, province: rateForm.province.trim() || null,
        minOrderVnd: digits(rateForm.minOrderVnd), feeVnd: digits(rateForm.feeVnd), sortOrder: digits(rateForm.sortOrder), active: rateForm.active,
      });
      setRateForm(null);
      setMsg({ ok: true, text: "Đã lưu bảng phí." });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được.") });
    }
  }

  async function saveCarrier() {
    if (!carrierForm) return;
    try {
      await opsApi.saveCarrier(carrierForm.id, {
        code: carrierForm.code.trim().toUpperCase(), name: carrierForm.name.trim(), trackingUrlTemplate: carrierForm.trackingUrlTemplate.trim() || null,
        active: carrierForm.active, note: carrierForm.note.trim() || null,
      });
      setCarrierForm(null);
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được.") });
    }
  }

  const carrierName = (id: number | null) => carriers?.find((c) => c.id === id)?.name ?? "Mọi đơn vị";

  return (
    <main className="space-y-5">
      <PageHeader title="Đơn vị vận chuyển & phí" subtitle="Đơn vị giao hàng và bảng phí ship. Khi tạo đơn, hệ thống chọn mức phí khớp tỉnh và giá trị đơn cao nhất." />
      <ShippingTabs />
      <Notice msg={msg} />
      {carriers === null ? <Loading /> : (
        <>
          <Card title="Bảng phí ship" actions={<button type="button" className={btnPrimary} onClick={() => setRateForm(EMPTY_RATE)}><Plus className="h-4 w-4" /> Thêm mức phí</button>}>
            {rateForm && (
              <div className="mb-4 grid gap-3 rounded border border-[var(--border-subtle)] p-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Tên mức phí *"><input className={inputCls} value={rateForm.name} onChange={(e) => setRateForm({ ...rateForm, name: e.target.value })} placeholder="Nội thành HCM" /></Field>
                <Field label="Tỉnh / Thành" hint="Để trống = toàn quốc."><input className={inputCls} value={rateForm.province} onChange={(e) => setRateForm({ ...rateForm, province: e.target.value })} /></Field>
                <Field label="Đơn từ (đ)"><input className={inputCls} inputMode="numeric" value={rateForm.minOrderVnd} onChange={(e) => setRateForm({ ...rateForm, minOrderVnd: e.target.value })} /></Field>
                <Field label="Phí (đ)" hint="0 = miễn phí."><input className={inputCls} inputMode="numeric" value={rateForm.feeVnd} onChange={(e) => setRateForm({ ...rateForm, feeVnd: e.target.value })} /></Field>
                <Field label="Đơn vị">
                  <select className={inputCls} value={rateForm.carrierId} onChange={(e) => setRateForm({ ...rateForm, carrierId: e.target.value })}>
                    <option value="">Mọi đơn vị</option>
                    {carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
                <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={rateForm.active} onChange={(e) => setRateForm({ ...rateForm, active: e.target.checked })} /> Đang dùng</label>
                <div className="flex items-end gap-2 sm:col-span-2">
                  <button type="button" className={btnPrimary} onClick={() => void saveRate()}>Lưu</button>
                  <button type="button" className={btnGhost} onClick={() => setRateForm(null)}>Đóng</button>
                </div>
              </div>
            )}
            <table className="w-full">
              <thead className="border-b border-[var(--border-subtle)]"><tr><th className={thCls}>Mức phí</th><th className={thCls}>Tỉnh</th><th className={thCls}>Đơn từ</th><th className={thCls}>Phí</th><th className={thCls}>Đơn vị</th><th className={thCls} /></tr></thead>
              <tbody>
                {rates.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">Chưa có mức phí. Đơn sẽ tính phí 0đ cho đến khi bạn thêm.</td></tr>}
                {rates.map((r) => (
                  <tr key={r.id} className={`border-b border-[var(--border-subtle)] last:border-0 ${r.active ? "" : "opacity-50"}`}>
                    <td className={tdCls}>{r.name}</td>
                    <td className={tdCls}>{r.province ?? "Toàn quốc"}</td>
                    <td className={tdCls}>{formatVnd(r.minOrderVnd)}</td>
                    <td className={tdCls}>{r.feeVnd === 0 ? "Miễn phí" : formatVnd(r.feeVnd)}</td>
                    <td className={tdCls}>{carrierName(r.carrierId)}</td>
                    <td className={`${tdCls} whitespace-nowrap text-right`}>
                      <button type="button" className={btnGhost} onClick={() => setRateForm({ id: r.id, name: r.name, carrierId: r.carrierId ? String(r.carrierId) : "", province: r.province ?? "", minOrderVnd: String(r.minOrderVnd), feeVnd: String(r.feeVnd), sortOrder: String(r.sortOrder), active: r.active })}>Sửa</button>{" "}
                      <button type="button" className={btnGhost} aria-label="Xóa" onClick={() => { if (window.confirm("Xóa mức phí này?")) void opsApi.deleteRate(r.id).then(load); }}><Trash2 className="h-4 w-4 text-[var(--status-danger)]" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="Đơn vị vận chuyển" actions={<button type="button" className={btnGhost} onClick={() => setCarrierForm({ id: null, code: "", name: "", trackingUrlTemplate: "", active: true, note: "" })}><Plus className="h-4 w-4" /> Thêm đơn vị</button>}>
            {carrierForm && (
              <div className="mb-4 grid gap-3 rounded border border-[var(--border-subtle)] p-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Mã *"><input className={`${inputCls} uppercase`} value={carrierForm.code} onChange={(e) => setCarrierForm({ ...carrierForm, code: e.target.value })} /></Field>
                <Field label="Tên *"><input className={inputCls} value={carrierForm.name} onChange={(e) => setCarrierForm({ ...carrierForm, name: e.target.value })} /></Field>
                <Field label="Link tra vận đơn" hint="Dùng {code} cho mã vận đơn." className="lg:col-span-2"><input className={inputCls} value={carrierForm.trackingUrlTemplate} onChange={(e) => setCarrierForm({ ...carrierForm, trackingUrlTemplate: e.target.value })} /></Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={carrierForm.active} onChange={(e) => setCarrierForm({ ...carrierForm, active: e.target.checked })} /> Đang dùng</label>
                <div className="flex gap-2 sm:col-span-2">
                  <button type="button" className={btnPrimary} onClick={() => void saveCarrier()}>Lưu</button>
                  <button type="button" className={btnGhost} onClick={() => setCarrierForm(null)}>Đóng</button>
                </div>
              </div>
            )}
            <ul className="divide-y divide-[var(--border-subtle)]">
              {carriers.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><span className="font-medium">{c.name}</span> <span className="font-mono text-xs text-[var(--text-secondary)]">{c.code}</span>{!c.active && <span className="ml-2 text-xs text-[var(--text-secondary)]">(tắt)</span>}</span>
                  <button type="button" className={btnGhost} onClick={() => setCarrierForm({ id: c.id, code: c.code, name: c.name, trackingUrlTemplate: c.trackingUrlTemplate ?? "", active: c.active, note: c.note ?? "" })}>Sửa</button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </main>
  );
}
