"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Trash2, Upload } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import { formatVnd } from "@/lib/format";
import { CHANNEL_LABELS, type Channel } from "@/lib/ops-api";
import { saveFile } from "@/lib/product-file-api";
import {
  ADJUST_LABELS, SCOPE_LABELS, adjustedPrice, pricebookApi,
  type PriceAdjust, type PriceBook, type PriceRow, type PriceScope,
} from "@/lib/pricebook-api";
import type { Branch, CustomerGroup } from "@/lib/types";
import VariantPicker from "@/components/stock/VariantPicker";
import PriceImportDialog from "./PriceImportDialog";
import { Card, Field, Loading, Notice, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const CHANNELS: Channel[] = ["WEB", "SHOWROOM", "FACEBOOK", "ZALO", "SHOPEE", "PHONE"];
const digits = (s: string) => s.replace(/\D/g, "");

interface Form {
  code: string;
  name: string;
  scopeType: PriceScope;
  targets: string[];
  adjustType: PriceAdjust;
  adjustValue: string;
  rounding: number;
  active: boolean;
  note: string;
}
const EMPTY: Form = { code: "", name: "", scopeType: "BRANCH", targets: [], adjustType: "NONE", adjustValue: "", rounding: 0, active: true, note: "" };

type EditRow = PriceRow & { draft: string; dirty: boolean };

export default function PriceBookForm({ id }: { id?: number }) {
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(id ? null : EMPTY);
  const [book, setBook] = useState<PriceBook | null>(null);
  const [rows, setRows] = useState<EditRow[]>([]);
  const [removed, setRemoved] = useState<number[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const d = await pricebookApi.get(id);
      setBook(d.list);
      setForm({
        code: d.list.code, name: d.list.name, scopeType: d.list.scopeType, targets: d.list.targets, adjustType: d.list.adjustType,
        adjustValue: d.list.adjustValue ? String(d.list.adjustValue) : "", rounding: d.list.rounding, active: d.list.active, note: d.list.note ?? "",
      });
      setRows(d.prices.map((r) => ({ ...r, draft: r.priceVnd != null ? String(r.priceVnd) : "", dirty: false })));
      setRemoved([]);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được bảng giá.") });
    }
  }, [id]);

  useEffect(() => {
    adminApi.listBranches().then(setBranches).catch(() => undefined);
    adminApi.listCustomerGroups().then(setGroups).catch(() => undefined);
    void load();
    if (id && new URLSearchParams(window.location.search).get("created")) setMsg({ ok: true, text: "Đã tạo bảng giá. Thêm giá riêng cho từng phiên bản bên dưới (không bắt buộc)." });
  }, [id, load]);

  if (!form) return msg ? <Notice msg={msg} /> : <Loading />;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const lockedGroup = book?.groupId != null;
  const options: { value: string; label: string }[] =
    form.scopeType === "BRANCH" ? branches.map((b) => ({ value: String(b.id), label: b.name }))
      : form.scopeType === "GROUP" ? groups.map((g) => ({ value: String(g.id), label: g.name }))
        : form.scopeType === "CHANNEL" ? CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABELS[c] })) : [];
  const adjValue = Number(digits(form.adjustValue) || 0);
  const preview = (base: number) => form.adjustType === "NONE" ? null : adjustedPrice(base, form.adjustType, adjValue, form.rounding);

  async function save() {
    if (!form) return;
    setMsg(null);
    setSaving(true);
    try {
      const saved = await pricebookApi.save(id ?? null, {
        code: form.code.trim() || null, name: form.name.trim(), scopeType: form.scopeType, targets: form.scopeType === "ALL" ? [] : form.targets,
        adjustType: form.adjustType, adjustValue: adjValue, rounding: form.rounding, active: form.active, note: form.note.trim() || null,
      });
      const changes = [
        ...rows.filter((r) => r.dirty).map((r) => ({ variantId: r.variantId, priceVnd: r.draft ? Number(digits(r.draft)) : null })),
        ...removed.map((v) => ({ variantId: v, priceVnd: null })),
      ];
      if (changes.length) await pricebookApi.setPrices(saved.id, changes);
      if (!id) {
        router.push(`/catalog/price-lists/${saved.id}?created=1`);
        return;
      }
      await load();
      setMsg({ ok: true, text: "Đã lưu bảng giá." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được bảng giá.") });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!id || !book) return;
    if (!window.confirm(`Xóa bảng giá ${book.code}? Đơn đã tạo không bị ảnh hưởng.`)) return;
    try {
      await pricebookApi.remove(id);
      router.push("/catalog/price-lists");
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không xóa được.") });
    }
  }

  async function exportOne() {
    if (!id) return;
    try {
      saveFile(await pricebookApi.export(id));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không xuất được file.") });
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/catalog/price-lists" className={`${btnGhost} h-8 px-2`} aria-label="Quay lại danh sách bảng giá"><ArrowLeft className="h-4 w-4" /></Link>
          <h1 className="truncate text-lg font-semibold">{book ? `${book.code} · ${book.name}` : "Thêm bảng giá"}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {id && <button className={btnGhost} onClick={() => void exportOne()}><Download className="h-4 w-4" /> Xuất file</button>}
          {id && <button className={btnGhost} onClick={() => setImporting(true)}><Upload className="h-4 w-4" /> Nhập file</button>}
          {id && <button className={`${btnGhost} text-red-600`} onClick={() => void remove()}><Trash2 className="h-4 w-4" /> Xóa</button>}
          <button className={btnPrimary} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu…" : "Lưu"}</button>
        </div>
      </div>
      <Notice msg={msg} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Thông tin bảng giá">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tên bảng giá"><input className={inputCls} value={form.name} maxLength={150} onChange={(e) => set("name", e.target.value)} placeholder="VD: Giá Shopee" /></Field>
            <Field label="Mã bảng giá" hint={id ? undefined : "Để trống để tự sinh (BG0001…)"}>
              <input className={`${inputCls} font-mono uppercase`} value={form.code} maxLength={40} onChange={(e) => set("code", e.target.value.toUpperCase())} />
            </Field>
            <Field label="Áp dụng cho" className="sm:col-span-2">
              <select className={inputCls} value={form.scopeType} disabled={lockedGroup}
                onChange={(e) => setForm({ ...form, scopeType: e.target.value as PriceScope, targets: [] })}>
                <option value="ALL">Tất cả đơn hàng</option>
                {(["BRANCH", "GROUP", "CHANNEL"] as const).map((s) => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}
              </select>
            </Field>
          </div>
          {form.scopeType !== "ALL" && (
            <div className="mt-3 grid gap-2 rounded border border-[var(--border-subtle)] p-3 sm:grid-cols-3">
              {options.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Chưa có lựa chọn nào.</p>}
              {options.map((o) => (
                <label key={o.value} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--brand-primary)]" disabled={lockedGroup}
                    checked={form.targets.includes(o.value)}
                    onChange={(e) => set("targets", e.target.checked ? [...form.targets, o.value] : form.targets.filter((x) => x !== o.value))} />
                  {o.label}
                </label>
              ))}
            </div>
          )}
          {lockedGroup && <p className="mt-2 text-xs text-[var(--text-secondary)]">Đây là bảng giá riêng của nhóm khách (sửa được cả ở màn sản phẩm).</p>}
          <Field label="Ghi chú" className="mt-3"><input className={inputCls} value={form.note} maxLength={500} onChange={(e) => set("note", e.target.value)} /></Field>
        </Card>

        <Card title="Điều chỉnh giá">
          <div className="space-y-3">
            <Field label="Cách tính giá" hint="Phiên bản có giá riêng thì dùng giá riêng, còn lại tính từ giá bán lẻ.">
              <select className={inputCls} value={form.adjustType} onChange={(e) => set("adjustType", e.target.value as PriceAdjust)}>
                {(Object.keys(ADJUST_LABELS) as PriceAdjust[]).map((a) => <option key={a} value={a}>{ADJUST_LABELS[a]}</option>)}
              </select>
            </Field>
            {form.adjustType !== "NONE" && (
              <>
                <Field label={form.adjustType.endsWith("PERCENT") ? "Mức điều chỉnh (%)" : "Mức điều chỉnh (đ)"}>
                  <input inputMode="numeric" className={`${inputCls} text-right`} value={form.adjustValue ? Number(digits(form.adjustValue)).toLocaleString("vi-VN") : ""}
                    onChange={(e) => set("adjustValue", digits(e.target.value))} />
                </Field>
                <Field label="Làm tròn giá">
                  <select className={inputCls} value={form.rounding} onChange={(e) => set("rounding", Number(e.target.value))}>
                    <option value={0}>Không làm tròn</option>
                    <option value={100}>Tròn 100 đ</option>
                    <option value={1000}>Tròn 1.000 đ</option>
                    <option value={10000}>Tròn 10.000 đ</option>
                  </select>
                </Field>
                <p className="rounded bg-[var(--bg-page)] px-3 py-2 text-xs">Ví dụ: giá bán lẻ 1.000.000 đ → <b>{formatVnd(preview(1_000_000) ?? 1_000_000)}</b></p>
              </>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[var(--brand-primary)]" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
              Đang áp dụng
            </label>
          </div>
        </Card>
      </div>

      <Card title={`Giá riêng từng phiên bản (${rows.length})`}>
        <div className="mb-3 max-w-xl">
          <VariantPicker placeholder="Thêm phiên bản: quét mã vạch hoặc gõ SKU / tên" onPick={(h) => {
            if (rows.some((r) => r.variantId === h.variantId)) return;
            setRemoved((x) => x.filter((v) => v !== h.variantId));
            setRows((rs) => [{ variantId: h.variantId, productId: h.productId, sku: h.sku, productName: h.productName, sizeLabel: h.sizeLabel,
              colorLabel: h.colorLabel, basePriceVnd: h.priceVnd, priceVnd: null, effectivePriceVnd: h.priceVnd,
              draft: String(preview(h.priceVnd) ?? h.priceVnd), dirty: true }, ...rs]);
          }} />
        </div>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
            {form.adjustType === "NONE" ? "Chưa có giá riêng. Thêm phiên bản để đặt giá, hoặc chọn cách điều chỉnh giá ở trên." : "Chưa có giá riêng: mọi phiên bản dùng giá điều chỉnh ở trên."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr><th className={thCls}>Sản phẩm</th><th className={thCls}>SKU</th><th className={`${thCls} text-right`}>Giá bán lẻ</th><th className={`${thCls} text-right`}>Giá bảng giá</th><th className={thCls}><span className="sr-only">Xóa</span></th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const p = Number(digits(r.draft) || 0);
                  const diff = r.basePriceVnd ? Math.round(((p - r.basePriceVnd) / r.basePriceVnd) * 100) : 0;
                  return (
                    <tr key={r.variantId}>
                      <td className={tdCls}>
                        <div className="font-medium">{r.productName}</div>
                        <div className="text-xs text-[var(--text-secondary)]">{[r.sizeLabel, r.colorLabel].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className={`${tdCls} font-mono text-xs`}>{r.sku}</td>
                      <td className={`${tdCls} text-right tabular-nums`}>{formatVnd(r.basePriceVnd)}</td>
                      <td className={`${tdCls} text-right`}>
                        <input aria-label={`Giá bảng giá ${r.sku}`} inputMode="numeric" className={`${inputCls} w-36! text-right tabular-nums`}
                          value={r.draft ? Number(digits(r.draft)).toLocaleString("vi-VN") : ""}
                          onChange={(e) => setRows((rs) => rs.map((x) => (x.variantId === r.variantId ? { ...x, draft: digits(e.target.value), dirty: true } : x)))} />
                        {r.draft && diff !== 0 && <div className={`mt-0.5 text-xs ${diff < 0 ? "text-emerald-700" : "text-amber-700"}`}>{diff > 0 ? "+" : ""}{diff}%</div>}
                      </td>
                      <td className={tdCls}>
                        <button type="button" aria-label={`Bỏ giá riêng ${r.sku}`} className="p-1 text-red-600" onClick={() => {
                          setRows((rs) => rs.filter((x) => x.variantId !== r.variantId));
                          if (r.priceVnd != null) setRemoved((x) => [...x, r.variantId]);
                        }}><Trash2 className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-[var(--text-secondary)]">Bấm Lưu ở trên cùng để lưu cả thông tin và giá riêng.</p>
      </Card>
      {importing && id && <PriceImportDialog listId={id} onClose={() => setImporting(false)} onDone={() => void load()} />}
    </div>
  );
}
