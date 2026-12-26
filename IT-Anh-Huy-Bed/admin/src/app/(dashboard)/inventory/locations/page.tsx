"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Search, Trash2, Warehouse, X } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import type { Branch } from "@/lib/types";
import { stockOpsApi, type StorageLocation, type WarehouseRow } from "@/lib/stock-ops-api";
import VariantPicker from "@/components/stock/VariantPicker";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

type WhForm = { id: number | null; branchId: string; code: string; name: string; active: boolean };
type LocForm = { id: number | null; code: string; name: string; note: string; active: boolean };

export default function LocationsPage() {
  const [whs, setWhs] = useState<WarehouseRow[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [wh, setWh] = useState<number | null>(null);
  const [locs, setLocs] = useState<StorageLocation[] | null>(null);
  const [q, setQ] = useState("");
  const [whForm, setWhForm] = useState<WhForm | null>(null);
  const [locForm, setLocForm] = useState<LocForm | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadWhs = useCallback(async () => {
    try {
      const list = await stockOpsApi.warehouses();
      setWhs(list);
      setWh((cur) => cur ?? list.find((w) => w.active)?.id ?? list[0]?.id ?? null);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được danh sách kho.") });
    }
  }, []);
  const loadLocs = useCallback(async () => {
    if (!wh) return;
    try {
      setLocs(await stockOpsApi.locations(wh, q.trim() || undefined));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được vị trí.") });
      setLocs([]);
    }
  }, [wh, q]);
  useEffect(() => {
    void loadWhs();
    adminApi.listBranches().then(setBranches).catch(() => undefined);
  }, [loadWhs]);
  useEffect(() => {
    const t = setTimeout(() => void loadLocs(), 250);
    return () => clearTimeout(t);
  }, [loadLocs]);

  async function saveWh() {
    if (!whForm) return;
    setMsg(null);
    try {
      const saved = await stockOpsApi.saveWarehouse(whForm.id, { branchId: Number(whForm.branchId), code: whForm.code.trim() || null, name: whForm.name.trim(), active: whForm.active });
      setWhForm(null);
      setMsg({ ok: true, text: `Đã lưu kho ${saved.name}.` });
      await loadWhs();
      setWh(saved.id);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được kho.") });
    }
  }

  async function saveLoc() {
    if (!locForm || !wh) return;
    setMsg(null);
    try {
      await stockOpsApi.saveLocation(locForm.id, { warehouseId: wh, code: locForm.code.trim(), name: locForm.name.trim() || null, note: locForm.note.trim() || null, active: locForm.active });
      setLocForm(null);
      setMsg({ ok: true, text: "Đã lưu vị trí." });
      await Promise.all([loadLocs(), loadWhs()]);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được vị trí.") });
    }
  }

  async function act(fn: () => Promise<unknown>, ok?: string) {
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ ok: true, text: ok });
      await loadLocs();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Thao tác không thành công.") });
    }
  }

  const current = whs.find((w) => w.id === wh);

  return (
    <main className="space-y-5">
      <PageHeader title="Vị trí lưu kho" subtitle="Đặt mã kệ / ngăn cho từng kho và gắn sản phẩm vào vị trí để soạn hàng nhanh. Tìm theo SKU để biết hàng đang nằm ở đâu." />
      <Notice msg={msg} />
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card title="Kho hàng" actions={<button className={`${btnGhost} h-8 px-2 text-xs`} onClick={() => setWhForm({ id: null, branchId: String(branches[0]?.id ?? ""), code: "", name: "", active: true })}><Plus className="h-3.5 w-3.5" /> Thêm kho</button>}>
          <ul className="space-y-1">
            {whs.map((w) => (
              <li key={w.id} className={`flex items-center justify-between gap-2 rounded px-2 py-2 text-sm ${w.id === wh ? "bg-[var(--bg-page)] font-medium" : ""}`}>
                <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setWh(w.id)}>
                  <Warehouse className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                  <span className="truncate">{w.name}{!w.active && <span className="ml-1 text-xs text-[var(--text-secondary)]">(ngừng dùng)</span>}</span>
                  <span className="ml-auto text-xs text-[var(--text-secondary)]">{w.locationCount}</span>
                </button>
                <button aria-label={`Sửa kho ${w.name}`} className="p-1 text-[var(--text-secondary)]" onClick={() => setWhForm({ id: w.id, branchId: String(w.branchId), code: w.code, name: w.name, active: w.active })}><Pencil className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
          {whForm && (
            <div className="mt-3 space-y-2 rounded border border-[var(--border-subtle)] p-3">
              <Field label="Tên kho"><input className={inputCls} value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} /></Field>
              <Field label="Mã kho" hint={whForm.id ? undefined : "Để trống để tự sinh"}><input className={`${inputCls} uppercase`} value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })} /></Field>
              <Field label="Chi nhánh">
                <select className={inputCls} value={whForm.branchId} onChange={(e) => setWhForm({ ...whForm, branchId: e.target.value })}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
              {whForm.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--brand-primary)]" checked={whForm.active} onChange={(e) => setWhForm({ ...whForm, active: e.target.checked })} /> Đang dùng</label>}
              <div className="flex gap-2"><button className={btnPrimary} onClick={() => void saveWh()}>Lưu</button><button className={btnGhost} onClick={() => setWhForm(null)}>Hủy</button></div>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-64 flex-1">
              <span className="sr-only">Tìm vị trí hoặc sản phẩm</span>
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              <input className={`${inputCls} pl-8`} placeholder="Tìm mã vị trí, SKU, tên sản phẩm hoặc quét mã vạch" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <button className={btnPrimary} disabled={!wh} onClick={() => setLocForm({ id: null, code: "", name: "", note: "", active: true })}><Plus className="h-4 w-4" /> Thêm vị trí</button>
          </div>
          {locForm && (
            <Card title={locForm.id ? "Sửa vị trí" : `Thêm vị trí vào ${current?.name ?? "kho"}`}>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Mã vị trí"><input autoFocus className={`${inputCls} uppercase`} placeholder="VD: A1-01" value={locForm.code} onChange={(e) => setLocForm({ ...locForm, code: e.target.value.toUpperCase() })} /></Field>
                <Field label="Tên / mô tả"><input className={inputCls} placeholder="VD: Kệ A tầng 1" value={locForm.name} onChange={(e) => setLocForm({ ...locForm, name: e.target.value })} /></Field>
                <Field label="Ghi chú"><input className={inputCls} value={locForm.note} onChange={(e) => setLocForm({ ...locForm, note: e.target.value })} /></Field>
              </div>
              {locForm.id && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[var(--brand-primary)]" checked={locForm.active} onChange={(e) => setLocForm({ ...locForm, active: e.target.checked })} /> Đang dùng</label>}
              <div className="mt-3 flex gap-2"><button className={btnPrimary} onClick={() => void saveLoc()}>Lưu</button><button className={btnGhost} onClick={() => setLocForm(null)}>Hủy</button></div>
            </Card>
          )}
          {locs === null ? <Loading /> : locs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-10 text-center text-sm text-[var(--text-secondary)]">
              {q ? "Không tìm thấy vị trí nào." : "Kho này chưa có vị trí lưu. Bấm Thêm vị trí để tạo (VD: A1-01, A1-02…)."}
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {locs.map((l) => (
                <section key={l.id} className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 ${l.active ? "" : "opacity-60"}`}>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-mono text-base font-semibold">{l.code}</h3>
                      {l.name && <p className="text-xs text-[var(--text-secondary)]">{l.name}</p>}
                    </div>
                    <div className="flex gap-1">
                      <button aria-label={`Sửa vị trí ${l.code}`} className="p-1 text-[var(--text-secondary)]" onClick={() => setLocForm({ id: l.id, code: l.code, name: l.name ?? "", note: l.note ?? "", active: l.active })}><Pencil className="h-4 w-4" /></button>
                      <button aria-label={`Xóa vị trí ${l.code}`} className="p-1 text-red-600" onClick={() => { if (window.confirm(`Xóa vị trí ${l.code}?`)) void act(() => stockOpsApi.deleteLocation(l.id), "Đã xóa vị trí."); }}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                  <ul className="mb-3 space-y-1">
                    {l.items.length === 0 && <li className="text-xs text-[var(--text-secondary)]">Chưa gắn sản phẩm.</li>}
                    {l.items.map((it) => (
                      <li key={it.variantId} className="flex items-center justify-between gap-2 rounded bg-[var(--bg-page)] px-2 py-1 text-xs">
                        <span className="min-w-0 truncate"><b>{it.sku}</b> · {it.productName}{it.variantLabel ? ` · ${it.variantLabel}` : ""}</span>
                        <span className="shrink-0 text-[var(--text-secondary)]">Tồn {it.onHand}</span>
                        <button aria-label={`Bỏ ${it.sku} khỏi ${l.code}`} className="shrink-0 text-[var(--text-secondary)] hover:text-red-600" onClick={() => void act(() => stockOpsApi.removeLocationItem(l.id, it.variantId))}><X className="h-3.5 w-3.5" /></button>
                      </li>
                    ))}
                  </ul>
                  <VariantPicker placeholder="Gắn sản phẩm: quét / gõ SKU" onPick={(h) => void act(() => stockOpsApi.addLocationItem(l.id, h.variantId))} />
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
