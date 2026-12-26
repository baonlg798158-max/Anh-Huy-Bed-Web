"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import StockTabs from "@/components/stock/StockTabs";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatVnd } from "@/lib/format";
import { stockApi, type Supplier, type SupplierInput } from "@/lib/stock-api";

const EMPTY: SupplierInput = { name: "", code: "", phone: "", email: "", address: "", taxCode: "", note: "", active: true };

export default function SuppliersPage() {
  const [rows, setRows] = useState<Supplier[] | null>(null);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id: number | null; form: SupplierInput } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (term = "") => {
    try {
      setRows(await stockApi.suppliers(term));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được nhà cung cấp.") });
      setRows([]);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!editing) return;
    setSaving(true);
    setMsg(null);
    try {
      const body = { ...editing.form, code: editing.form.code?.trim() || undefined };
      if (editing.id) await stockApi.updateSupplier(editing.id, body);
      else await stockApi.createSupplier(body);
      setEditing(null);
      setMsg({ ok: true, text: "Đã lưu nhà cung cấp." });
      await load(q);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được.") });
    } finally {
      setSaving(false);
    }
  }

  const set = (k: keyof SupplierInput, v: string | boolean) => editing && setEditing({ ...editing, form: { ...editing.form, [k]: v } });

  return (
    <main className="space-y-5">
      <PageHeader title="Nhà cung cấp" subtitle="Danh sách nơi nhập hàng và công nợ phải trả."
        actions={<button type="button" className={btnPrimary} onClick={() => setEditing({ id: null, form: { ...EMPTY } })}><Plus className="h-4 w-4" aria-hidden="true" /> Thêm nhà cung cấp</button>} />
      <StockTabs />
      <Notice msg={msg} />
      {editing && (
        <Card title={editing.id ? "Sửa nhà cung cấp" : "Nhà cung cấp mới"}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Tên nhà cung cấp *"><input className={inputCls} value={editing.form.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Mã (để trống sẽ tự sinh)"><input className={inputCls} value={editing.form.code ?? ""} onChange={(e) => set("code", e.target.value.toUpperCase())} /></Field>
            <Field label="Số điện thoại"><input className={inputCls} value={editing.form.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
            <Field label="Email"><input className={inputCls} value={editing.form.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Field>
            <Field label="Mã số thuế"><input className={inputCls} value={editing.form.taxCode ?? ""} onChange={(e) => set("taxCode", e.target.value)} /></Field>
            <Field label="Địa chỉ"><input className={inputCls} value={editing.form.address ?? ""} onChange={(e) => set("address", e.target.value)} /></Field>
            <Field label="Ghi chú" className="md:col-span-2"><input className={inputCls} value={editing.form.note ?? ""} onChange={(e) => set("note", e.target.value)} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={editing.form.active !== false} onChange={(e) => set("active", e.target.checked)} /> Đang giao dịch
            </label>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" className={btnPrimary} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu..." : "Lưu"}</button>
            <button type="button" className={btnGhost} onClick={() => setEditing(null)}>Hủy</button>
          </div>
        </Card>
      )}
      <Card>
        <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(q.trim()); }}>
          <label className="relative flex-1">
            <span className="sr-only">Tìm nhà cung cấp</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên, mã hoặc SĐT" />
          </label>
          <button type="submit" className={btnGhost}>Tìm</button>
        </form>
        {rows === null ? <Loading /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-[var(--border-subtle)]">
                <tr>
                  <th className={thCls}>Nhà cung cấp</th>
                  <th className={thCls}>Liên hệ</th>
                  <th className={`${thCls} text-right`}>Số phiếu</th>
                  <th className={`${thCls} text-right`}>Tổng nhập</th>
                  <th className={`${thCls} text-right`}>Đã trả</th>
                  <th className={`${thCls} text-right`}>Còn nợ</th>
                  <th className={thCls}></th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">Chưa có nhà cung cấp.</td></tr>}
                {rows.map((s) => (
                  <tr key={s.id} className="border-b border-[var(--border-subtle)] last:border-0">
                    <td className={tdCls}>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{s.code}{s.active ? "" : " · Ngừng giao dịch"}</div>
                    </td>
                    <td className={tdCls}><div>{s.phone ?? "—"}</div><div className="text-xs text-[var(--text-secondary)]">{s.address}</div></td>
                    <td className={`${tdCls} text-right`}>{s.orderCount}</td>
                    <td className={`${tdCls} text-right`}>{formatVnd(s.totalPurchasedVnd)}</td>
                    <td className={`${tdCls} text-right`}>{formatVnd(s.paidVnd)}</td>
                    <td className={`${tdCls} text-right font-semibold ${s.debtVnd > 0 ? "text-[var(--status-danger)]" : ""}`}>{formatVnd(s.debtVnd)}</td>
                    <td className={`${tdCls} text-right`}>
                      <button type="button" className="text-sm text-[var(--brand-primary)] hover:underline"
                        onClick={() => setEditing({ id: s.id, form: { name: s.name, code: s.code, phone: s.phone ?? "", email: s.email ?? "", address: s.address ?? "", taxCode: s.taxCode ?? "", note: s.note ?? "", active: s.active } })}>
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
