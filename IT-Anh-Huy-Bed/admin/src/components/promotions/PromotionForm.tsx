"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search, Shuffle, X } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import { formatVnd } from "@/lib/format";
import type { AdminProductDetailDto, Branch, Category, CustomerGroup } from "@/lib/types";
import {
  CHANNEL_LABELS, PROMO_KIND_LABELS, opsApi, promoKind,
  type Channel, type PromoKind, type PromoTargetRole, type PromoType, type Promotion, type PromotionRequest,
} from "@/lib/ops-api";
import { Card, Field, Loading, Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";
import { STATUS_META, promoStatus } from "./promo-utils";
import { VN_PROVINCES } from "./provinces";

type Picked = { id: number; label: string };
type Targets = Partial<Record<PromoTargetRole, Picked[]>>;
const ALL_CHANNELS: Channel[] = ["WEB", "SHOWROOM", "FACEBOOK", "ZALO", "SHOPEE", "PHONE"];

interface Form {
  applyMode: "CODE" | "AUTO";
  code: string;
  name: string;
  note: string;
  promoType: PromoType;
  value: string;
  maxDiscount: string;
  hasMax: boolean;
  productScope: Promotion["productScope"];
  buyQty: string;
  getQty: string;
  giftFree: boolean;
  getPercent: string;
  maxApply: string;
  shipFull: boolean;
  provinceAll: boolean;
  provinces: string[];
  conditionType: Promotion["conditionType"];
  minOrder: string;
  minQty: string;
  customerScope: Promotion["customerScope"];
  branchAll: boolean;
  hasLimit: boolean;
  usageLimit: string;
  oncePerCustomer: boolean;
  combineOrder: boolean;
  combineProduct: boolean;
  combineShip: boolean;
  startsAt: string;
  endsAt: string;
  noEnd: boolean;
  channelAll: boolean;
  channels: Channel[];
  active: boolean;
}

const DEFAULT_TYPE: Record<PromoKind, PromoType> = { ORDER: "ORDER_PERCENT", PRODUCT: "PRODUCT_PERCENT", BXGY: "BUY_X_GET_Y", SHIP: "FREESHIP" };

function localNow() {
  const d = new Date();
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
const toLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const digits = (s: string) => s.replace(/\D/g, "");
const num = (s: string) => (digits(s) ? Number.parseInt(digits(s), 10) : null);
const money = (s: string) => (num(s) != null ? formatVnd(num(s)!) : "");

function blank(kind: PromoKind, mode: "CODE" | "AUTO"): Form {
  return {
    applyMode: mode, code: "", name: "", note: "", promoType: DEFAULT_TYPE[kind], value: kind === "SHIP" ? "" : "", maxDiscount: "", hasMax: false,
    productScope: "ALL", buyQty: "1", getQty: "1", giftFree: true, getPercent: "50", maxApply: "", shipFull: true, provinceAll: true, provinces: [],
    conditionType: "NONE", minOrder: "", minQty: "", customerScope: "ALL", branchAll: true, hasLimit: false, usageLimit: "",
    oncePerCustomer: false, combineOrder: false, combineProduct: false, combineShip: false, startsAt: localNow(), endsAt: "", noEnd: true,
    channelAll: true, channels: [], active: true,
  };
}

function fromPromotion(p: Promotion): Form {
  const kind = promoKind(p.promoType);
  return {
    applyMode: p.applyMode, code: p.code ?? "", name: p.name, note: p.note ?? "", promoType: p.promoType,
    value: kind === "SHIP" ? (p.value ? String(p.value) : "") : String(p.value), maxDiscount: p.maxDiscountVnd ? String(p.maxDiscountVnd) : "",
    hasMax: p.maxDiscountVnd != null, productScope: p.productScope, buyQty: String(p.buyQty ?? 1), getQty: String(p.getQty ?? 1),
    giftFree: (p.getPercent ?? 100) >= 100, getPercent: String(p.getPercent && p.getPercent < 100 ? p.getPercent : 50),
    maxApply: p.maxApplyPerOrder ? String(p.maxApplyPerOrder) : "", shipFull: !p.value, provinceAll: !p.provinces,
    provinces: p.provinces ? p.provinces.split(",") : [], conditionType: p.conditionType,
    minOrder: p.minOrderVnd ? String(p.minOrderVnd) : "", minQty: p.minQty ? String(p.minQty) : "", customerScope: p.customerScope,
    branchAll: !(p.targets.BRANCH?.length), hasLimit: p.usageLimit != null, usageLimit: p.usageLimit ? String(p.usageLimit) : "",
    oncePerCustomer: p.oncePerCustomer, combineOrder: p.combineOrder, combineProduct: p.combineProduct, combineShip: p.combineShip,
    startsAt: toLocal(p.startsAt), endsAt: toLocal(p.endsAt), noEnd: !p.endsAt, channelAll: !p.channels,
    channels: (p.channels ? p.channels.split(",") : []) as Channel[], active: p.active,
  };
}

function Radio({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="h-4 w-4 accent-[var(--brand-primary)]" />
      <span>{children}</span>
    </label>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--brand-primary)]" />
      <span>{children}</span>
    </label>
  );
}

function MoneyInput({ value, onChange, label, suffix = "đ" }: { value: string; onChange: (v: string) => void; label: string; suffix?: string }) {
  return (
    <span className="relative block">
      <input aria-label={label} inputMode="numeric" className={`${inputCls} pr-8 text-right tabular-nums`}
        value={value ? Number(digits(value)).toLocaleString("vi-VN") : ""} onChange={(e) => onChange(digits(e.target.value))} />
      <span className="pointer-events-none absolute right-2.5 top-2 text-sm text-[var(--text-secondary)]">{suffix}</span>
    </span>
  );
}

function Chips({ items, onRemove }: { items: Picked[]; onRemove: (id: number) => void }) {
  if (!items.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {items.map((x) => (
        <li key={x.id} className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-xs">
          {x.label}
          <button type="button" aria-label={`Bỏ ${x.label}`} onClick={() => onRemove(x.id)} className="text-[var(--text-secondary)] hover:text-red-600">
            <X className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Tìm sản phẩm theo tên / SKU; chọn cả sản phẩm hoặc từng phiên bản. */
function ProductSearch({ allowProduct, allowVariant, onPick, placeholder }: {
  allowProduct: boolean; allowVariant: boolean; placeholder?: string;
  onPick: (kind: "PRODUCT" | "VARIANT", item: Picked) => void;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<AdminProductDetailDto[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      adminApi.listProducts({ q: q.trim() || undefined, size: 20 }).then((r) => setHits(r.items)).catch(() => setHits([]));
    }, 250);
  }, [q]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div className="relative" ref={box}>
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
      <input aria-label="Tìm sản phẩm" className={`${inputCls} pl-8`} placeholder={placeholder ?? "Tìm theo tên hoặc SKU"} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && hits.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-md border border-[var(--border-subtle)] bg-white py-1 shadow-lg">
          {hits.map((p) => (
            <li key={p.id} className="border-b border-[var(--border-subtle)] last:border-0">
              {allowProduct ? (
                <button type="button" className="block w-full px-3 py-2 text-left text-sm font-medium hover:bg-[var(--bg-page)]"
                  onClick={() => { onPick("PRODUCT", { id: p.id, label: p.name }); setOpen(false); setQ(""); }}>
                  {p.name} <span className="text-xs font-normal text-[var(--text-secondary)]">· cả sản phẩm ({p.variants.length} phiên bản)</span>
                </button>
              ) : (
                <div className="px-3 pt-2 text-sm font-medium">{p.name}</div>
              )}
              {allowVariant && p.variants.map((v) => {
                const label = [p.name, v.sizeLabel, v.colorLabel].filter(Boolean).join(" · ") + ` (${v.sku})`;
                return (
                  <button key={v.id} type="button" className="block w-full px-6 py-1.5 text-left text-xs hover:bg-[var(--bg-page)]"
                    onClick={() => { onPick("VARIANT", { id: v.id, label }); setOpen(false); setQ(""); }}>
                    {[v.sizeLabel, v.colorLabel].filter(Boolean).join(" · ") || v.sku} <span className="text-[var(--text-secondary)]">· {v.sku} · {formatVnd(v.priceVnd)}</span>
                  </button>
                );
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CustomerSearch({ onPick }: { onPick: (item: Picked) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ id: number; fullName: string; phone: string }[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => {
      adminApi.listCustomers({ q: q.trim(), size: 10 }).then((r) => setHits(r.items)).catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
      <input aria-label="Tìm khách hàng" className={`${inputCls} pl-8`} placeholder="Tìm theo tên hoặc số điện thoại" value={q} onChange={(e) => setQ(e.target.value)} />
      {hits.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-md border border-[var(--border-subtle)] bg-white py-1 shadow-lg">
          {hits.map((c) => (
            <li key={c.id}>
              <button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--bg-page)]"
                onClick={() => { onPick({ id: c.id, label: `${c.fullName} · ${c.phone}` }); setQ(""); setHits([]); }}>
                {c.fullName} <span className="text-[var(--text-secondary)]">· {c.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PromotionForm({ id }: { id?: number }) {
  const router = useRouter();
  const [kind, setKind] = useState<PromoKind | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [targets, setTargets] = useState<Targets>({});
  const [original, setOriginal] = useState<Promotion | null>(null);
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    adminApi.listCustomerGroups().then(setGroups).catch(() => undefined);
    adminApi.listCategories().then(setCategories).catch(() => undefined);
    adminApi.listBranches().then(setBranches).catch(() => undefined);
    if (id) {
      Promise.all([opsApi.promotion(id), opsApi.promotionLabels(id)]).then(([p, labels]) => {
        setOriginal(p);
        setKind(promoKind(p.promoType));
        setForm(fromPromotion(p));
        const t: Targets = {};
        for (const [role, ids] of Object.entries(p.targets) as [PromoTargetRole, number[]][]) {
          t[role] = ids.map((x) => ({ id: x, label: labels[role]?.[String(x)] ?? `#${x}` }));
        }
        setTargets(t);
        if (new URLSearchParams(window.location.search).get("created")) setMsg({ ok: true, text: "Đã tạo khuyến mại." });
      }).catch((e) => setMsg({ ok: false, text: errText(e, "Không tải được khuyến mại.") }));
    } else {
      const sp = new URLSearchParams(window.location.search);
      const k = (sp.get("kind") ?? "ORDER") as PromoKind;
      const kk: PromoKind = ["ORDER", "PRODUCT", "BXGY", "SHIP"].includes(k) ? k : "ORDER";
      setKind(kk);
      setForm(blank(kk, sp.get("mode") === "AUTO" ? "AUTO" : "CODE"));
    }
  }, [id]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const addTarget = (role: PromoTargetRole, item: Picked) =>
    setTargets((t) => ({ ...t, [role]: [...(t[role] ?? []).filter((x) => x.id !== item.id), item] }));
  const removeTarget = (role: PromoTargetRole, idv: number) =>
    setTargets((t) => ({ ...t, [role]: (t[role] ?? []).filter((x) => x.id !== idv) }));
  const toggleTarget = (role: PromoTargetRole, item: Picked, on: boolean) => (on ? addTarget(role, item) : removeTarget(role, item.id));
  const has = (role: PromoTargetRole, idv: number) => (targets[role] ?? []).some((x) => x.id === idv);

  const summary = useMemo(() => (form && kind ? buildSummary(form, kind, targets) : []), [form, kind, targets]);

  if (!form || !kind) {
    return msg ? <Notice msg={msg} /> : <Loading />;
  }
  const isPercent = form.promoType.endsWith("_PERCENT");
  const title = id ? (form.applyMode === "CODE" ? `Mã ${original?.code ?? ""}` : original?.name ?? "") : `Tạo ${form.applyMode === "CODE" ? "mã" : "chương trình"}: ${PROMO_KIND_LABELS[kind]}`;

  function randomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
    set("code", s);
  }

  async function save() {
    if (!form || !kind) return;
    setMsg(null);
    const ids = (role: PromoTargetRole) => (targets[role] ?? []).map((x) => x.id);
    const t: Partial<Record<PromoTargetRole, number[]>> = {};
    if (form.customerScope === "GROUPS") t.GROUP = ids("GROUP");
    if (form.customerScope === "CUSTOMERS") t.CUSTOMER = ids("CUSTOMER");
    if (!form.branchAll) t.BRANCH = ids("BRANCH");
    if (kind === "PRODUCT") {
      if (form.productScope === "PRODUCTS") t.PRODUCT = ids("PRODUCT");
      if (form.productScope === "VARIANTS") t.VARIANT = ids("VARIANT");
      if (form.productScope === "CATEGORIES") t.CATEGORY = ids("CATEGORY");
    }
    if (kind === "BXGY") {
      t.BUY_PRODUCT = ids("BUY_PRODUCT");
      t.BUY_VARIANT = ids("BUY_VARIANT");
      t.GET_PRODUCT = ids("GET_PRODUCT");
      t.GET_VARIANT = ids("GET_VARIANT");
    }
    if (!form.branchAll && !(t.BRANCH ?? []).length) { setMsg({ ok: false, text: "Chọn ít nhất 1 chi nhánh hoặc chọn Tất cả chi nhánh." }); return; }
    if (!form.noEnd && !form.endsAt) { setMsg({ ok: false, text: "Chọn ngày kết thúc hoặc tích Không có ngày kết thúc." }); return; }
    if (!form.channelAll && !form.channels.length) { setMsg({ ok: false, text: "Chọn ít nhất 1 kênh bán hoặc chọn Tất cả kênh." }); return; }
    if (kind === "SHIP" && !form.provinceAll && !form.provinces.length) { setMsg({ ok: false, text: "Chọn ít nhất 1 tỉnh / thành." }); return; }
    const body: PromotionRequest = {
      applyMode: form.applyMode, code: form.applyMode === "CODE" ? form.code.trim().toUpperCase() : null, name: form.name.trim(),
      note: form.note.trim() || null, promoType: form.promoType,
      value: kind === "SHIP" ? (form.shipFull ? 0 : num(form.value) ?? 0) : kind === "BXGY" ? 0 : num(form.value) ?? 0,
      maxDiscountVnd: isPercent && form.hasMax ? num(form.maxDiscount) : null,
      productScope: kind === "PRODUCT" ? form.productScope : "ALL",
      buyQty: kind === "BXGY" ? num(form.buyQty) : null, getQty: kind === "BXGY" ? num(form.getQty) : null,
      getPercent: kind === "BXGY" ? (form.giftFree ? 100 : num(form.getPercent)) : null,
      maxApplyPerOrder: kind === "BXGY" ? num(form.maxApply) : null,
      provinces: kind === "SHIP" && !form.provinceAll ? form.provinces.join(",") : "",
      conditionType: form.conditionType, minOrderVnd: form.conditionType === "MIN_ORDER" ? num(form.minOrder) ?? 0 : 0,
      minQty: form.conditionType === "MIN_QTY" ? num(form.minQty) : null, customerScope: form.customerScope,
      usageLimit: form.hasLimit ? num(form.usageLimit) : null, oncePerCustomer: form.oncePerCustomer,
      combineOrder: kind !== "ORDER" && form.combineOrder, combineProduct: kind !== "PRODUCT" && kind !== "BXGY" && form.combineProduct,
      combineShip: kind !== "SHIP" && form.combineShip,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
      endsAt: form.noEnd || !form.endsAt ? null : new Date(form.endsAt).toISOString(),
      channels: form.channelAll ? "" : form.channels.join(","), active: form.active, targets: t,
    };
    setSaving(true);
    try {
      const saved = await opsApi.savePromotion(id ?? null, body);
      if (!id) {
        router.push(`/promotions/${saved.id}?created=1`);
        return;
      }
      setOriginal(saved);
      setMsg({ ok: true, text: "Đã lưu khuyến mại." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được khuyến mại.") });
    } finally {
      setSaving(false);
    }
  }

  const st = original ? STATUS_META[promoStatus(original)] : null;
  const otherCats: { key: "combineOrder" | "combineProduct" | "combineShip"; label: string }[] = [
    ...(kind !== "ORDER" ? [{ key: "combineOrder" as const, label: "Giảm giá đơn hàng" }] : []),
    ...(kind !== "PRODUCT" && kind !== "BXGY" ? [{ key: "combineProduct" as const, label: "Giảm giá sản phẩm / Mua X tặng Y" }] : []),
    ...(kind !== "SHIP" ? [{ key: "combineShip" as const, label: "Miễn phí vận chuyển" }] : []),
  ];

  return (
    <div className="space-y-5 pb-10">
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Link href={`/promotions?mode=${form.applyMode}`} className={`${btnGhost} h-8 px-2`} aria-label="Quay lại danh sách khuyến mại">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate text-lg font-semibold">{title}</h1>
          {st && <span className={`rounded border px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>}
        </div>
        <div className="flex gap-2">
          <Link href={`/promotions?mode=${form.applyMode}`} className={btnGhost}>Hủy</Link>
          <button className={btnPrimary} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu…" : "Lưu"}</button>
        </div>
      </div>
      <Notice msg={msg} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card title={form.applyMode === "CODE" ? "Mã khuyến mại" : "Chương trình khuyến mại"}>
            <div className="space-y-3">
              {form.applyMode === "CODE" && (
                <Field label="Mã khuyến mại" hint="Khách nhập mã này khi đặt hàng. Chỉ gồm chữ, số, - hoặc _ (3–40 ký tự).">
                  <div className="flex gap-2">
                    <input className={`${inputCls} font-mono uppercase`} value={form.code} maxLength={40} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="VD: TET2027" />
                    <button type="button" className={`${btnGhost} shrink-0`} onClick={randomCode}><Shuffle className="h-4 w-4" /> Tạo ngẫu nhiên</button>
                  </div>
                </Field>
              )}
              <Field label={form.applyMode === "CODE" ? "Tên gợi nhớ" : "Tên chương trình"} hint={form.applyMode === "AUTO" ? "Tên này hiện cho khách trong giỏ hàng." : undefined}>
                <input className={inputCls} value={form.name} maxLength={150} onChange={(e) => set("name", e.target.value)} placeholder="VD: Giảm 10% mừng khai trương" />
              </Field>
              <Field label="Mô tả (nội bộ)">
                <textarea className={`${inputCls} h-20 py-2`} value={form.note} onChange={(e) => set("note", e.target.value)} />
              </Field>
            </div>
          </Card>

          {kind === "ORDER" && (
            <Card title="Giá trị khuyến mại">
              <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                <Field label="Kiểu giảm">
                  <select className={inputCls} value={form.promoType} onChange={(e) => set("promoType", e.target.value as PromoType)}>
                    <option value="ORDER_PERCENT">Theo phần trăm</option>
                    <option value="ORDER_AMOUNT">Theo số tiền</option>
                  </select>
                </Field>
                <Field label="Giá trị giảm">
                  <MoneyInput label="Giá trị giảm" value={form.value} onChange={(v) => set("value", v)} suffix={isPercent ? "%" : "đ"} />
                </Field>
              </div>
              {isPercent && <MaxDiscount form={form} set={set} />}
            </Card>
          )}

          {kind === "PRODUCT" && (
            <Card title="Giá trị khuyến mại">
              <div className="grid gap-3 sm:grid-cols-[220px_minmax(0,1fr)]">
                <Field label="Kiểu giảm">
                  <select className={inputCls} value={form.promoType} onChange={(e) => set("promoType", e.target.value as PromoType)}>
                    <option value="PRODUCT_PERCENT">Giảm theo phần trăm</option>
                    <option value="PRODUCT_AMOUNT">Giảm số tiền trên mỗi sản phẩm</option>
                    <option value="PRODUCT_FIXED">Đồng giá</option>
                  </select>
                </Field>
                <Field label={form.promoType === "PRODUCT_FIXED" ? "Giá bán đồng giá" : "Giá trị giảm"}>
                  <MoneyInput label="Giá trị" value={form.value} onChange={(v) => set("value", v)} suffix={isPercent ? "%" : "đ"} />
                </Field>
              </div>
              {isPercent && <MaxDiscount form={form} set={set} />}
              <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
                <p className="mb-2 text-sm font-medium">Áp dụng cho</p>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  <Radio name="pscope" checked={form.productScope === "ALL"} onChange={() => set("productScope", "ALL")}>Tất cả sản phẩm</Radio>
                  <Radio name="pscope" checked={form.productScope === "PRODUCTS"} onChange={() => set("productScope", "PRODUCTS")}>Sản phẩm</Radio>
                  <Radio name="pscope" checked={form.productScope === "VARIANTS"} onChange={() => set("productScope", "VARIANTS")}>Phiên bản sản phẩm</Radio>
                  <Radio name="pscope" checked={form.productScope === "CATEGORIES"} onChange={() => set("productScope", "CATEGORIES")}>Danh mục</Radio>
                </div>
                {(form.productScope === "PRODUCTS" || form.productScope === "VARIANTS") && (
                  <div className="mt-3">
                    <ProductSearch allowProduct={form.productScope === "PRODUCTS"} allowVariant={form.productScope === "VARIANTS"}
                      onPick={(k, item) => addTarget(k, item)} />
                    <Chips items={targets[form.productScope === "PRODUCTS" ? "PRODUCT" : "VARIANT"] ?? []}
                      onRemove={(x) => removeTarget(form.productScope === "PRODUCTS" ? "PRODUCT" : "VARIANT", x)} />
                  </div>
                )}
                {form.productScope === "CATEGORIES" && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {categories.map((c) => (
                      <Check key={c.id} checked={has("CATEGORY", c.id)} onChange={(on) => toggleTarget("CATEGORY", { id: c.id, label: c.name }, on)}>{c.name}</Check>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          )}

          {kind === "BXGY" && (
            <Card title="Giá trị khuyến mại">
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-sm font-medium">Khách hàng mua</p>
                  <div className="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <Field label="Số lượng"><input inputMode="numeric" className={inputCls} value={form.buyQty} onChange={(e) => set("buyQty", digits(e.target.value))} /></Field>
                    <Field label="Sản phẩm mua" hint="Để trống = mua bất kỳ sản phẩm nào.">
                      <ProductSearch allowProduct allowVariant onPick={(k, item) => addTarget(k === "PRODUCT" ? "BUY_PRODUCT" : "BUY_VARIANT", item)} />
                    </Field>
                  </div>
                  <Chips items={targets.BUY_PRODUCT ?? []} onRemove={(x) => removeTarget("BUY_PRODUCT", x)} />
                  <Chips items={targets.BUY_VARIANT ?? []} onRemove={(x) => removeTarget("BUY_VARIANT", x)} />
                </div>
                <div className="border-t border-[var(--border-subtle)] pt-4">
                  <p className="mb-2 text-sm font-medium">Khách hàng được tặng</p>
                  <div className="grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <Field label="Số lượng"><input inputMode="numeric" className={inputCls} value={form.getQty} onChange={(e) => set("getQty", digits(e.target.value))} /></Field>
                    <Field label="Sản phẩm tặng" hint="Nhân viên / khách thêm sản phẩm tặng vào đơn, hệ thống tự giảm giá.">
                      <ProductSearch allowProduct allowVariant onPick={(k, item) => addTarget(k === "PRODUCT" ? "GET_PRODUCT" : "GET_VARIANT", item)} />
                    </Field>
                  </div>
                  <Chips items={targets.GET_PRODUCT ?? []} onRemove={(x) => removeTarget("GET_PRODUCT", x)} />
                  <Chips items={targets.GET_VARIANT ?? []} onRemove={(x) => removeTarget("GET_VARIANT", x)} />
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                    <Radio name="gift" checked={form.giftFree} onChange={() => set("giftFree", true)}>Miễn phí</Radio>
                    <Radio name="gift" checked={!form.giftFree} onChange={() => set("giftFree", false)}>Giảm theo %</Radio>
                    {!form.giftFree && (
                      <span className="w-28"><MoneyInput label="Phần trăm giảm hàng tặng" value={form.getPercent} onChange={(v) => set("getPercent", v)} suffix="%" /></span>
                    )}
                  </div>
                </div>
                <Field label="Số lần áp dụng tối đa trên 1 đơn" hint="Để trống = không giới hạn." className="max-w-xs">
                  <input inputMode="numeric" className={inputCls} value={form.maxApply} onChange={(e) => set("maxApply", digits(e.target.value))} />
                </Field>
              </div>
            </Card>
          )}

          {kind === "SHIP" && (
            <Card title="Giá trị khuyến mại">
              <div className="space-y-3">
                <Radio name="ship" checked={form.shipFull} onChange={() => set("shipFull", true)}>Miễn phí toàn bộ phí vận chuyển</Radio>
                <div className="flex flex-wrap items-center gap-3">
                  <Radio name="ship" checked={!form.shipFull} onChange={() => set("shipFull", false)}>Giảm phí vận chuyển tối đa</Radio>
                  {!form.shipFull && <span className="w-44"><MoneyInput label="Mức giảm phí vận chuyển tối đa" value={form.value} onChange={(v) => set("value", v)} /></span>}
                </div>
                <div className="border-t border-[var(--border-subtle)] pt-3">
                  <p className="mb-2 text-sm font-medium">Tỉnh / thành phố áp dụng</p>
                  <div className="flex flex-wrap gap-x-5 gap-y-2">
                    <Radio name="prov" checked={form.provinceAll} onChange={() => set("provinceAll", true)}>Tất cả tỉnh thành</Radio>
                    <Radio name="prov" checked={!form.provinceAll} onChange={() => set("provinceAll", false)}>Tỉnh thành được chọn</Radio>
                  </div>
                  {!form.provinceAll && (
                    <div className="mt-3 grid max-h-64 gap-2 overflow-auto rounded border border-[var(--border-subtle)] p-3 sm:grid-cols-3">
                      {VN_PROVINCES.map((pv) => (
                        <Check key={pv} checked={form.provinces.includes(pv)}
                          onChange={(on) => set("provinces", on ? [...form.provinces, pv] : form.provinces.filter((x) => x !== pv))}>{pv}</Check>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card title="Điều kiện áp dụng">
            <div className="space-y-2">
              <Radio name="cond" checked={form.conditionType === "NONE"} onChange={() => set("conditionType", "NONE")}>Không có điều kiện</Radio>
              <div className="flex flex-wrap items-center gap-3">
                <Radio name="cond" checked={form.conditionType === "MIN_ORDER"} onChange={() => set("conditionType", "MIN_ORDER")}>Tổng giá trị đơn hàng tối thiểu</Radio>
                {form.conditionType === "MIN_ORDER" && <span className="w-44"><MoneyInput label="Tổng giá trị đơn tối thiểu" value={form.minOrder} onChange={(v) => set("minOrder", v)} /></span>}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Radio name="cond" checked={form.conditionType === "MIN_QTY"} onChange={() => set("conditionType", "MIN_QTY")}>
                  Tổng số lượng sản phẩm {kind === "PRODUCT" ? "được giảm " : ""}tối thiểu
                </Radio>
                {form.conditionType === "MIN_QTY" && <span className="w-28"><MoneyInput label="Số lượng tối thiểu" value={form.minQty} onChange={(v) => set("minQty", v)} suffix="sp" /></span>}
              </div>
            </div>
          </Card>

          <Card title="Khách hàng áp dụng">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <Radio name="cust" checked={form.customerScope === "ALL"} onChange={() => set("customerScope", "ALL")}>Tất cả khách hàng</Radio>
              <Radio name="cust" checked={form.customerScope === "GROUPS"} onChange={() => set("customerScope", "GROUPS")}>Nhóm khách hàng đã lưu</Radio>
              <Radio name="cust" checked={form.customerScope === "CUSTOMERS"} onChange={() => set("customerScope", "CUSTOMERS")}>Khách hàng cụ thể</Radio>
            </div>
            {form.customerScope === "GROUPS" && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {groups.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Chưa có nhóm khách nào.</p>}
                {groups.map((g) => (
                  <Check key={g.id} checked={has("GROUP", g.id)} onChange={(on) => toggleTarget("GROUP", { id: g.id, label: g.name }, on)}>{g.name}</Check>
                ))}
              </div>
            )}
            {form.customerScope === "CUSTOMERS" && (
              <div className="mt-3">
                <CustomerSearch onPick={(item) => addTarget("CUSTOMER", item)} />
                <Chips items={targets.CUSTOMER ?? []} onRemove={(x) => removeTarget("CUSTOMER", x)} />
              </div>
            )}
          </Card>

          <Card title="Chi nhánh áp dụng">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <Radio name="branch" checked={form.branchAll} onChange={() => set("branchAll", true)}>Tất cả chi nhánh</Radio>
              <Radio name="branch" checked={!form.branchAll} onChange={() => set("branchAll", false)}>Chi nhánh được chọn</Radio>
            </div>
            {!form.branchAll && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {branches.map((b) => (
                  <Check key={b.id} checked={has("BRANCH", b.id)} onChange={(on) => toggleTarget("BRANCH", { id: b.id, label: b.name }, on)}>{b.name}</Check>
                ))}
              </div>
            )}
          </Card>

          <Card title="Giới hạn sử dụng">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <Check checked={form.hasLimit} onChange={(v) => set("hasLimit", v)}>Giới hạn tổng số lượt sử dụng</Check>
                {form.hasLimit && <span className="w-32"><MoneyInput label="Tổng số lượt" value={form.usageLimit} onChange={(v) => set("usageLimit", v)} suffix="lượt" /></span>}
              </div>
              <Check checked={form.oncePerCustomer} onChange={(v) => set("oncePerCustomer", v)}>Mỗi khách hàng chỉ được sử dụng 1 lần (theo số điện thoại)</Check>
              {original && <p className="text-xs text-[var(--text-secondary)]">Đã dùng {original.usedCount} lượt.</p>}
            </div>
          </Card>

          <Card title="Kết hợp khuyến mại">
            <p className="mb-2 text-xs text-[var(--text-secondary)]">Được dùng cùng lúc với (cả hai khuyến mại đều phải cho phép kết hợp):</p>
            <div className="space-y-2">
              {otherCats.map((c) => <Check key={c.key} checked={form[c.key]} onChange={(v) => set(c.key, v)}>{c.label}</Check>)}
            </div>
          </Card>

          <Card title="Thời gian áp dụng">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Ngày bắt đầu"><input type="datetime-local" className={inputCls} value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} /></Field>
              <Field label="Ngày kết thúc">
                <input type="datetime-local" className={inputCls} value={form.noEnd ? "" : form.endsAt} disabled={form.noEnd} onChange={(e) => set("endsAt", e.target.value)} />
              </Field>
            </div>
            <div className="mt-2"><Check checked={form.noEnd} onChange={(v) => set("noEnd", v)}>Không có ngày kết thúc</Check></div>
          </Card>

          <Card title="Kênh bán hàng">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <Radio name="chan" checked={form.channelAll} onChange={() => set("channelAll", true)}>Tất cả kênh</Radio>
              <Radio name="chan" checked={!form.channelAll} onChange={() => set("channelAll", false)}>Kênh được chọn</Radio>
            </div>
            {!form.channelAll && (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {ALL_CHANNELS.map((c) => (
                  <Check key={c} checked={form.channels.includes(c)} onChange={(on) => set("channels", on ? [...form.channels, c] : form.channels.filter((x) => x !== c))}>{CHANNEL_LABELS[c]}</Check>
                ))}
              </div>
            )}
          </Card>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <Card title="Tóm tắt">
            <ul className="list-disc space-y-1.5 pl-4 text-sm">
              {summary.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </Card>
          <Card title="Trạng thái">
            <Check checked={form.active} onChange={(v) => set("active", v)}>Đang hoạt động</Check>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">Bỏ tích để tạm ngừng mà không xóa.</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function MaxDiscount({ form, set }: { form: Form; set: <K extends keyof Form>(k: K, v: Form[K]) => void }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Check checked={form.hasMax} onChange={(v) => set("hasMax", v)}>Giới hạn số tiền giảm tối đa</Check>
      {form.hasMax && <span className="w-44"><MoneyInput label="Giảm tối đa" value={form.maxDiscount} onChange={(v) => set("maxDiscount", v)} /></span>}
    </div>
  );
}

function buildSummary(f: Form, kind: PromoKind, t: Targets): string[] {
  const out: string[] = [];
  out.push(f.applyMode === "CODE" ? `Mã ${f.code || "(chưa nhập)"} · ${PROMO_KIND_LABELS[kind]}` : `Chương trình tự áp dụng · ${PROMO_KIND_LABELS[kind]}`);
  const pct = f.promoType.endsWith("_PERCENT");
  if (kind === "ORDER") out.push(`Giảm ${pct ? `${f.value || 0}%` : money(f.value) || "0 đ"} tổng đơn${pct && f.hasMax && f.maxDiscount ? `, tối đa ${money(f.maxDiscount)}` : ""}`);
  if (kind === "PRODUCT") {
    const scope = f.productScope === "ALL" ? "mọi sản phẩm" : f.productScope === "CATEGORIES" ? `${(t.CATEGORY ?? []).length} danh mục`
      : f.productScope === "PRODUCTS" ? `${(t.PRODUCT ?? []).length} sản phẩm` : `${(t.VARIANT ?? []).length} phiên bản`;
    const v = f.promoType === "PRODUCT_FIXED" ? `Đồng giá ${money(f.value) || "0 đ"}` : pct ? `Giảm ${f.value || 0}%` : `Giảm ${money(f.value) || "0 đ"} mỗi sản phẩm`;
    out.push(`${v} cho ${scope}`);
  }
  if (kind === "BXGY") {
    const buys = (t.BUY_PRODUCT ?? []).length + (t.BUY_VARIANT ?? []).length;
    const gets = (t.GET_PRODUCT ?? []).length + (t.GET_VARIANT ?? []).length;
    out.push(`Mua ${f.buyQty || 1} ${buys ? "sản phẩm đã chọn" : "sản phẩm bất kỳ"}, ${f.giftFree ? "tặng" : `giảm ${f.getPercent || 0}% cho`} ${f.getQty || 1} sản phẩm tặng (${gets} lựa chọn)`);
    if (f.maxApply) out.push(`Tối đa ${f.maxApply} lần / đơn`);
  }
  if (kind === "SHIP") {
    out.push(f.shipFull ? "Miễn phí toàn bộ phí vận chuyển" : `Giảm phí vận chuyển tối đa ${money(f.value) || "0 đ"}`);
    out.push(f.provinceAll ? "Mọi tỉnh thành" : `${f.provinces.length} tỉnh thành`);
  }
  if (f.conditionType === "MIN_ORDER") out.push(`Đơn từ ${money(f.minOrder) || "0 đ"}`);
  if (f.conditionType === "MIN_QTY") out.push(`Mua từ ${f.minQty || 0} sản phẩm`);
  out.push(f.customerScope === "ALL" ? "Mọi khách hàng" : f.customerScope === "GROUPS" ? `${(t.GROUP ?? []).length} nhóm khách` : `${(t.CUSTOMER ?? []).length} khách hàng cụ thể`);
  if (!f.branchAll) out.push(`${(t.BRANCH ?? []).length} chi nhánh`);
  if (f.hasLimit && f.usageLimit) out.push(`Tối đa ${f.usageLimit} lượt`);
  if (f.oncePerCustomer) out.push("Mỗi khách dùng 1 lần");
  const comb = [f.combineOrder && kind !== "ORDER" ? "giảm đơn" : "", f.combineProduct && kind !== "PRODUCT" && kind !== "BXGY" ? "giảm sản phẩm" : "", f.combineShip && kind !== "SHIP" ? "miễn ship" : ""].filter(Boolean);
  out.push(comb.length ? `Kết hợp được với ${comb.join(", ")}` : "Không kết hợp khuyến mại khác");
  out.push(f.noEnd ? "Không có ngày kết thúc" : `Kết thúc ${f.endsAt ? new Date(f.endsAt).toLocaleString("vi-VN") : "(chưa chọn)"}`);
  return out;
}
