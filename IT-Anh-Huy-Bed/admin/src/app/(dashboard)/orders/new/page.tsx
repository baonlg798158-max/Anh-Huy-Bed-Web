"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Info, Minus, Plus, RefreshCw, ScanBarcode, Trash2 } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import { formatVnd } from "@/lib/format";
import type { CustomerGroup } from "@/lib/types";
import { CHANNEL_LABELS, DELIVERY_REQ_LABELS, PAY_METHOD_LABELS, SHIPPING_METHOD_LABELS, opsApi, type Carrier, type Channel, type CreateOrderRequest, type DeliveryRequirement, type Quote, type ShippingMethod, type Staff, type VariantHit } from "@/lib/ops-api";
import type { Branch } from "@/lib/types";
import { Card, Field, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { DatePicker } from "@/components/ux/DatePicker";

interface CartLine extends VariantHit {
  quantity: number;
}

const STAFF_CHANNELS: Channel[] = ["SHOWROOM", "FACEBOOK", "ZALO", "SHOPEE", "PHONE", "WEB"];

function variantText(v: VariantHit) {
  return [v.sizeLabel, v.colorLabel, v.thicknessLabel, v.materialLabel].filter(Boolean).join(" · ");
}

/** Manual order entry (Sapo style): scan/search SKU, server-side quote, then create. All money math happens on the backend. */
export default function NewOrderPage() {
  const router = useRouter();
  // randomUUID chỉ có trên https/localhost; mở qua IP Wi-Fi (http) thì dùng cách dự phòng.
  const idemKey = useRef(
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
          (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)),
  );
  const [channel, setChannel] = useState<Channel>("SHOWROOM");
  const [orderCode, setOrderCode] = useState("");
  const [codePreview, setCodePreview] = useState("");
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [groupId, setGroupId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [address, setAddress] = useState("");
  const [province, setProvince] = useState("");
  const [carrierCode, setCarrierCode] = useState("");
  const [shippingFee, setShippingFee] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [note, setNote] = useState("");
  const [confirmNow, setConfirmNow] = useState(true);
  const [invoice, setInvoice] = useState(false);
  const [invCompany, setInvCompany] = useState("");
  const [invTax, setInvTax] = useState("");
  const [invAddress, setInvAddress] = useState("");
  const [invEmail, setInvEmail] = useState("");

  const [q, setQ] = useState("");
  const [hits, setHits] = useState<VariantHit[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  // Sapo-style extras
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [branchId, setBranchId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [orderedOn, setOrderedOn] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [manualDiscount, setManualDiscount] = useState("");
  const [showDiscount, setShowDiscount] = useState(false);
  const [showShipFee, setShowShipFee] = useState(false);
  const [paidNow, setPaidNow] = useState(false);
  const [payMethod, setPayMethod] = useState("CASH");
  const [shipMethod, setShipMethod] = useState<ShippingMethod>("CARRIER");
  const [cod, setCod] = useState("");
  const [codTouched, setCodTouched] = useState(false);
  const [weight, setWeight] = useState("");
  const [dims, setDims] = useState({ l: "", w: "", h: "" });
  const [deliveryReq, setDeliveryReq] = useState<DeliveryRequirement>("VIEW_NO_TRY");
  const [shipNote, setShipNote] = useState("");

  useEffect(() => {
    adminApi.listCustomerGroups().then(setGroups).catch(() => setGroups([]));
    opsApi.carriers().then((c) => setCarriers(c.filter((x) => x.active))).catch(() => setCarriers([]));
    refreshCode();
    adminApi.listBranches().then((b) => { setBranches(b); setBranchId(String(b.find((x) => x.defaultBranch)?.id ?? b[0]?.id ?? "")); }).catch(() => setBranches([]));
    opsApi.staff().then((s) => setStaff(s.filter((u) => u.status === "ACTIVE"))).catch(() => setStaff([]));
    adminApi.me().then((m) => setAssignedTo(String(m.id))).catch(() => undefined);
  }, []);

  // "Tự sinh mã": clear any typed code and show the next automatic one (final code is assigned on save)
  function refreshCode() {
    setOrderCode("");
    opsApi.nextOrderCode().then(setCodePreview).catch(() => setCodePreview(""));
  }

  // live search (debounced)
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => {
      opsApi.searchVariants(term).then(setHits).catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  function addLine(v: VariantHit) {
    setCart((c) => {
      const found = c.find((l) => l.variantId === v.variantId);
      if (found) return c.map((l) => (l.variantId === v.variantId ? { ...l, quantity: l.quantity + 1 } : l));
      return [...c, { ...v, quantity: 1 }];
    });
    setQ("");
    setHits([]);
  }

  // Enter in the search box = barcode scanner: add the exact match straight away
  async function onSearchEnter() {
    const term = q.trim();
    if (!term) return;
    const list = await opsApi.searchVariants(term).catch(() => []);
    const exact = list.find((h) => h.barcode === term || h.sku.toLowerCase() === term.toLowerCase());
    if (exact) addLine(exact);
    else if (list.length === 1) addLine(list[0]);
    else setHits(list);
  }

  const request: CreateOrderRequest = useMemo(
    () => ({
      channel,
      customerGroupId: groupId ? Number(groupId) : null,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim() || null,
      shippingAddress: address.trim() || null,
      province: province.trim() || null,
      lines: cart.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      promotionCode: promoCode.trim() || null,
      shippingFeeVnd: shippingFee.trim() ? Math.max(0, Number.parseInt(shippingFee, 10) || 0) : null,
      carrierCode: carrierCode || null,
      note: note.trim() || null,
      confirmNow,
      invoiceRequested: invoice,
      invoiceCompany: invoice ? invCompany.trim() || null : null,
      invoiceTaxCode: invoice ? invTax.trim() || null : null,
      invoiceAddress: invoice ? invAddress.trim() || null : null,
      invoiceEmail: invoice ? invEmail.trim() || null : null,
      orderCode: orderCode.trim().toUpperCase() || null,
      extras: {
        branchId: branchId ? Number(branchId) : null,
        assignedTo: assignedTo ? Number(assignedTo) : null,
        orderedOn: orderedOn || null,
        deliveryDate: deliveryDate || null,
        tags: tags.length ? tags.join(", ") : null,
        manualDiscountVnd: manualDiscount ? Number(manualDiscount) : null,
        shippingMethod: shipMethod,
        codVnd: (shipMethod === "CARRIER" || shipMethod === "SELF") && codTouched ? Number(cod || 0) : null,
        weightG: weight ? Number(weight) : null,
        lengthCm: dims.l ? Number(dims.l) : null,
        widthCm: dims.w ? Number(dims.w) : null,
        heightCm: dims.h ? Number(dims.h) : null,
        deliveryRequirement: shipMethod === "CARRIER" ? deliveryReq : null,
        shippingNote: shipNote.trim() || null,
        paid: paidNow,
        paymentMethod: paidNow ? payMethod : null,
      },
    }),
    [orderCode, channel, groupId, customerName, customerPhone, customerEmail, address, province, cart, promoCode, shippingFee, carrierCode, note, confirmNow, invoice, invCompany, invTax, invAddress, invEmail,
      branchId, assignedTo, orderedOn, deliveryDate, tags, manualDiscount, shipMethod, cod, weight, dims, deliveryReq, shipNote, paidNow, payMethod]
  );

  // recompute quote on the server whenever price-affecting inputs change
  useEffect(() => {
    if (cart.length === 0) {
      setQuote(null);
      setQuoteErr(null);
      return;
    }
    const t = setTimeout(() => {
      opsApi
        .quote({ ...request, customerName: request.customerName || "Khách lẻ", customerPhone: request.customerPhone || "0900000000" })
        .then((r) => {
          setQuote(r);
          setQuoteErr(null);
        })
        .catch((e) => setQuoteErr(errText(e, "Không tính được giá.")));
    }, 300);
    return () => clearTimeout(t);
  }, [request, cart.length]);

  async function submit(asDraft = false) {
    setMsg(null);
    if (cart.length === 0) return setMsg({ ok: false, text: "Chưa có sản phẩm trong đơn." });
    if (!customerName.trim() || !customerPhone.trim()) return setMsg({ ok: false, text: "Nhập tên và số điện thoại khách." });
    setSaving(true);
    try {
      const order = await opsApi.createOrder({ ...request, saveAsDraft: asDraft }, asDraft ? `${idemKey.current}-draft` : idemKey.current);
      router.push(`/orders/${order.id}`);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tạo được đơn.") });
      setSaving(false);
    }
  }

  const codShown = codTouched ? cod : String(paidNow ? 0 : quote?.totalVnd ?? 0);
  const money = (s: string) => s.replace(/\D/g, "").slice(0, 13);
  function addTag(raw: string) {
    const t = raw.trim().replace(/,/g, "");
    if (t && !tags.includes(t) && tags.join(", ").length + t.length < 290) setTags([...tags, t]);
    setTagInput("");
  }

  return (
    <main className="space-y-5 pb-24">
      <div className="sticky top-0 z-30 -mx-4 flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 lg:-mx-6 lg:px-6">
        <Link href="/orders" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Đơn hàng
        </Link>
        <span className="flex-1 text-sm text-[var(--text-secondary)]">Đơn hàng chưa được lưu</span>
        <Link href="/orders" className={btnGhost}>Hủy</Link>
        <button type="button" className={btnGhost} disabled={saving} onClick={() => void submit(true)} title="Đơn nháp chưa giữ hàng trong kho.">Lưu nháp</button>
        <button type="button" className={btnPrimary} disabled={saving} onClick={() => void submit()}>{saving ? "Đang tạo..." : shipMethod === "DELIVERED" ? "Tạo đơn (khách đã nhận)" : "Tạo đơn và giao hàng"}</button>
      </div>
      <Notice msg={msg} />

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card title="Sản phẩm">
            <div className="relative">
              <ScanBarcode className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              <input
                aria-label="Tìm sản phẩm"
                className={`${inputCls} pl-9`}
                placeholder="Tìm theo tên, mã SKU, hoặc quét mã vạch rồi Enter"
                value={q}
                autoFocus
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void onSearchEnter();
                  }
                }}
              />
              {hits.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded border border-[var(--border-subtle)] bg-white shadow-lg">
                  {hits.map((h) => (
                    <li key={h.variantId}>
                      <button type="button" onClick={() => addLine(h)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-[var(--bg-page)]">
                        {h.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={h.imageUrl} alt="" className="h-9 w-9 rounded object-cover" />
                        ) : (
                          <span className="h-9 w-9 rounded bg-[var(--bg-page)]" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{h.productName}</span>
                          <span className="block truncate text-xs text-[var(--text-secondary)]">{h.sku} · {variantText(h)}</span>
                        </span>
                        <span className="text-right">
                          <span className="block font-medium">{formatVnd(h.priceVnd)}</span>
                          <span className={`block text-xs ${h.available > 0 ? "text-green-700" : "text-[var(--status-danger)]"}`}>{h.available > 0 ? `Còn ${h.available}` : "Hết hàng"}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-page)]">
                  <tr>
                    <th className={thCls}>Sản phẩm</th>
                    <th className={thCls}>Số lượng</th>
                    <th className={`${thCls} text-right`}>Đơn giá</th>
                    <th className={`${thCls} text-right`}>Thành tiền</th>
                    <th className={thCls} />
                  </tr>
                </thead>
                <tbody>
                  {cart.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">Chưa có sản phẩm. Quét mã hoặc tìm ở ô phía trên.</td></tr>
                  )}
                  {cart.map((l) => {
                    const ql = quote?.lines.find((x) => x.variantId === l.variantId);
                    return (
                      <tr key={l.variantId} className="border-b border-[var(--border-subtle)] last:border-0">
                        <td className={tdCls}>
                          <div className="font-medium text-[var(--brand-primary)]">{l.productName}</div>
                          <div className="text-xs text-[var(--text-secondary)]">{l.sku} · {variantText(l)}</div>
                          {l.quantity > l.available && <div className="text-xs text-[var(--status-danger)]">{l.available > 0 ? `Kho chỉ còn ${l.available}` : "Hết hàng"}</div>}
                        </td>
                        <td className={tdCls}>
                          <div className="inline-flex items-center rounded border border-[var(--border-subtle)]">
                            <button type="button" aria-label="Giảm" className="p-1.5" onClick={() => setCart((c) => c.map((x) => (x.variantId === l.variantId ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))}><Minus className="h-3.5 w-3.5" /></button>
                            <input aria-label={`Số lượng ${l.sku}`} className="w-12 text-center text-sm outline-none" inputMode="numeric" value={l.quantity}
                              onChange={(e) => { const n = Math.max(1, Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 1)); setCart((c) => c.map((x) => (x.variantId === l.variantId ? { ...x, quantity: n } : x))); }} />
                            <button type="button" aria-label="Tăng" className="p-1.5" onClick={() => setCart((c) => c.map((x) => (x.variantId === l.variantId ? { ...x, quantity: Math.min(999, x.quantity + 1) } : x)))}><Plus className="h-3.5 w-3.5" /></button>
                          </div>
                        </td>
                        <td className={`${tdCls} text-right`}>{formatVnd(ql?.unitPriceVnd ?? l.priceVnd)}</td>
                        <td className={`${tdCls} text-right font-medium`}>
                          {formatVnd(ql?.lineTotalVnd ?? l.priceVnd * l.quantity)}
                          {ql?.discountVnd ? <div className="text-xs font-normal text-emerald-700">-{formatVnd(ql.discountVnd)}</div> : null}
                        </td>
                        <td className={tdCls}>
                          <button type="button" aria-label="Xóa dòng" className="p-1 text-[var(--status-danger)]" onClick={() => setCart((c) => c.filter((x) => x.variantId !== l.variantId))}><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Thanh toán">
            {quoteErr && <p className="mb-2 text-xs text-[var(--status-danger)]">{quoteErr}</p>}
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt>Tổng tiền hàng <span className="text-[var(--text-secondary)]">· {cart.reduce((s, l) => s + l.quantity, 0)} sản phẩm</span></dt><dd>{formatVnd(quote?.subtotalVnd ?? 0)}</dd></div>
              <div className="flex items-center justify-between gap-3">
                <dt><button type="button" className="text-[var(--brand-primary)] hover:underline" onClick={() => setShowDiscount((v) => !v)}>Giảm giá / mã khuyến mại</button></dt>
                <dd>{quote?.discountVnd ? `-${formatVnd(quote.discountVnd)}` : formatVnd(0)}</dd>
              </div>
              {showDiscount && (
                <div className="grid gap-2 rounded bg-[var(--bg-page)] p-3 sm:grid-cols-2">
                  <Field label="Giảm thêm (đ)"><input className={inputCls} inputMode="numeric" value={manualDiscount} onChange={(e) => setManualDiscount(money(e.target.value))} /></Field>
                  <Field label="Mã khuyến mại"><input className={`${inputCls} uppercase`} value={promoCode} onChange={(e) => setPromoCode(e.target.value)} /></Field>
                </div>
              )}
              {(quote?.promotions ?? []).length > 0 && (
                <ul className="space-y-1 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  {quote!.promotions!.map((p, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span>{p.code ? `Mã ${p.code}` : "Chương trình"}: {p.name}</span>
                      <span className="tabular-nums">-{formatVnd(p.discountVnd + p.shippingDiscountVnd)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center justify-between gap-3">
                <dt><button type="button" className="text-[var(--brand-primary)] hover:underline" onClick={() => setShowShipFee((v) => !v)}>Phí giao hàng</button></dt>
                <dd>{formatVnd((quote?.shippingFeeVnd ?? 0) - (quote?.shippingDiscountVnd ?? 0))}</dd>
              </div>
              {showShipFee && (
                <div className="grid gap-2 rounded bg-[var(--bg-page)] p-3 sm:grid-cols-2">
                  <Field label="Phí ship (để trống = theo bảng phí)"><input className={inputCls} inputMode="numeric" value={shippingFee} onChange={(e) => setShippingFee(money(e.target.value))} /></Field>
                  <Field label="Tỉnh / Thành (để tính phí)"><input className={inputCls} value={province} onChange={(e) => setProvince(e.target.value)} /></Field>
                </div>
              )}
              <div className="flex justify-between text-[var(--text-secondary)]"><dt>Trong đó VAT</dt><dd>{formatVnd(quote?.taxVnd ?? 0)}</dd></div>
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-semibold"><dt>Thành tiền</dt><dd>{formatVnd(quote?.totalVnd ?? 0)}</dd></div>
            </dl>
            <div className="mt-4 space-y-2 rounded bg-[var(--bg-page)] p-3 text-sm">
              <label className="flex items-center gap-2"><input type="radio" name="paid" checked={paidNow} onChange={() => setPaidNow(true)} /> Đã thanh toán</label>
              <label className="flex items-center gap-2"><input type="radio" name="paid" checked={!paidNow} onChange={() => setPaidNow(false)} /> Thanh toán sau</label>
              {paidNow && (
                <Field label="Hình thức thanh toán" className="max-w-xs">
                  <select className={inputCls} value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                    {Object.entries(PAY_METHOD_LABELS).filter(([k]) => k !== "COD").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
              )}
            </div>
          </Card>

          <Card title="Hóa đơn điện tử">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={invoice} onChange={(e) => setInvoice(e.target.checked)} /> Thêm thông tin xuất hóa đơn
            </label>
            {invoice && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Tên công ty"><input className={inputCls} value={invCompany} onChange={(e) => setInvCompany(e.target.value)} /></Field>
                <Field label="Mã số thuế"><input className={inputCls} value={invTax} onChange={(e) => setInvTax(e.target.value)} /></Field>
                <Field label="Địa chỉ xuất hóa đơn"><input className={inputCls} value={invAddress} onChange={(e) => setInvAddress(e.target.value)} /></Field>
                <Field label="Email nhận hóa đơn"><input className={inputCls} type="email" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} /></Field>
              </div>
            )}
          </Card>

          <Card title="Giao hàng">
            <div className="grid gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Hình thức giao hàng">
              {(Object.keys(SHIPPING_METHOD_LABELS) as ShippingMethod[]).map((m) => (
                <label key={m} className={`flex cursor-pointer items-center gap-2 rounded border px-3 py-2 text-sm ${shipMethod === m ? "border-[var(--brand-primary)] text-[var(--brand-primary)]" : "border-[var(--border-subtle)]"}`}>
                  <input type="radio" name="shipMethod" checked={shipMethod === m} onChange={() => setShipMethod(m)} /> {SHIPPING_METHOD_LABELS[m]}
                </label>
              ))}
            </div>
            {shipMethod === "DELIVERED" && <p className="mt-3 text-sm text-[var(--text-secondary)]">Khách nhận hàng ngay tại cửa hàng: đơn được xác nhận, trừ kho và hoàn tất khi tạo.</p>}
            {shipMethod === "LATER" && <p className="mt-3 text-sm text-[var(--text-secondary)]">Đơn được tạo và giữ hàng. Khi cần giao, vào Xử lý đơn hàng để đóng gói.</p>}
            {(shipMethod === "CARRIER" || shipMethod === "SELF") && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Địa chỉ giao hàng" className="sm:col-span-2" hint={channel === "SHOWROOM" ? "Để trống nếu khách nhận tại showroom." : undefined}>
                  <input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} />
                </Field>
                {shipMethod === "CARRIER" && (
                  <Field label="Đơn vị vận chuyển">
                    <select className={inputCls} value={carrierCode} onChange={(e) => setCarrierCode(e.target.value)}>
                      <option value="">Chọn khi đóng gói</option>
                      {carriers.map((c) => <option key={c.id} value={c.code}>{c.name}</option>)}
                    </select>
                  </Field>
                )}
                <Field label="Tiền thu hộ COD (đ)" hint={codTouched ? undefined : "Mặc định bằng số tiền khách còn phải trả."}>
                  <input className={inputCls} inputMode="numeric" value={Number(codShown || 0).toLocaleString("vi-VN")} onChange={(e) => { setCodTouched(true); setCod(money(e.target.value)); }} />
                </Field>
                <Field label="Khối lượng (g)"><input className={inputCls} inputMode="numeric" value={weight} onChange={(e) => setWeight(money(e.target.value).slice(0, 7))} /></Field>
                <div className="grid grid-cols-3 gap-2">
                  {(["l", "w", "h"] as const).map((k) => (
                    <Field key={k} label={{ l: "Dài (cm)", w: "Rộng (cm)", h: "Cao (cm)" }[k]}>
                      <input className={inputCls} inputMode="numeric" value={dims[k]} onChange={(e) => setDims({ ...dims, [k]: money(e.target.value).slice(0, 4) })} />
                    </Field>
                  ))}
                </div>
                {shipMethod === "CARRIER" && (
                  <Field label="Yêu cầu giao hàng">
                    <select className={inputCls} value={deliveryReq} onChange={(e) => setDeliveryReq(e.target.value as DeliveryRequirement)}>
                      {(Object.keys(DELIVERY_REQ_LABELS) as DeliveryRequirement[]).map((k) => <option key={k} value={k}>{DELIVERY_REQ_LABELS[k]}</option>)}
                    </select>
                  </Field>
                )}
                <Field label={`Ghi chú giao hàng (${shipNote.length}/255)`} className="sm:col-span-2">
                  <textarea className={`${inputCls} h-16 py-2`} maxLength={255} value={shipNote} onChange={(e) => setShipNote(e.target.value)} />
                </Field>
              </div>
            )}
          </Card>
        </div>

        <aside className="space-y-4">
          <Card title="Nguồn đơn">
            <select className={inputCls} aria-label="Nguồn đơn" value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
              {STAFF_CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
            </select>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">Nguồn đơn giúp biết đơn đến từ kênh nào để báo cáo doanh thu theo kênh.</p>
          </Card>

          <Card title="Khách hàng">
            <div className="space-y-3">
              <Field label="Tên khách *"><input className={inputCls} value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></Field>
              <Field label="Số điện thoại *"><input className={inputCls} inputMode="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} /></Field>
              <Field label="Email"><input className={inputCls} type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} /></Field>
              <Field label="Nhóm khách (bảng giá)">
                <select className={inputCls} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                  <option value="">Giá bán lẻ</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </Field>
            </div>
          </Card>

          <Card title="Ghi chú">
            <textarea aria-label="Ghi chú đơn" className={`${inputCls} h-20 py-2`} placeholder="VD: Nhận hàng ghi công nợ" value={note} onChange={(e) => setNote(e.target.value)} />
          </Card>

          <Card title="Thông tin bổ sung">
            <div className="space-y-3">
              <Field label="Bán tại chi nhánh">
                <select className={inputCls} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
              <Field label="Nhân viên phụ trách">
                <select className={inputCls} value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                  <option value="">Chưa phân công</option>
                  {staff.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
              </Field>
              <Field label="Mã đơn tùy chỉnh" hint={orderCode.trim() ? "Dùng mã bạn nhập (ví dụ mã đơn Shopee)." : "Để trống: hệ thống tự sinh mã khi lưu."}>
                <div className="flex gap-2">
                  <input className={`${inputCls} font-mono uppercase`} value={orderCode} maxLength={32}
                    placeholder={codePreview ? `Tự sinh: ${codePreview}` : "Tự sinh khi lưu"}
                    onChange={(e) => setOrderCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, ""))} />
                  <button type="button" className={btnGhost} onClick={refreshCode} aria-label="Tự sinh mã" title="Tự sinh mã"><RefreshCw className="h-4 w-4" aria-hidden="true" /></button>
                </div>
              </Field>
              <Field label="Ngày đặt hàng" hint="Để trống = hôm nay. Dùng khi nhập lại đơn cũ.">
                <DatePicker className={inputCls} aria-label="Ngày đặt hàng" placeholder="Hôm nay" clearable value={orderedOn} max={new Date().toISOString().slice(0, 10)} onChange={setOrderedOn} />
              </Field>
              <Field label="Ngày hẹn giao">
                <DatePicker className={inputCls} aria-label="Ngày hẹn giao" clearable value={deliveryDate} onChange={setDeliveryDate} />
              </Field>
              <Field label="Tag">
                <div>
                  {tags.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1">
                      {tags.map((t) => (
                        <button key={t} type="button" className="rounded bg-[var(--bg-page)] px-2 py-0.5 text-xs" onClick={() => setTags(tags.filter((x) => x !== t))} aria-label={`Bỏ tag ${t}`}>{t} ×</button>
                      ))}
                    </div>
                  )}
                  <input className={inputCls} placeholder="Gõ tag rồi Enter" value={tagInput} onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagInput); } }} onBlur={() => tagInput && addTag(tagInput)} />
                </div>
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={confirmNow || shipMethod === "DELIVERED"} disabled={shipMethod === "DELIVERED"} onChange={(e) => setConfirmNow(e.target.checked)} /> Xác nhận đơn ngay (giữ hàng)
              </label>
              <p className="flex gap-1 text-xs text-[var(--text-secondary)]"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Giá, khuyến mại, VAT và phí ship luôn do hệ thống tính lại khi lưu.</p>
            </div>
          </Card>
        </aside>
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
        <button type="button" className={btnGhost} disabled={saving} onClick={() => void submit(true)}>Lưu nháp</button>
        <button type="button" className={btnPrimary} disabled={saving} onClick={() => void submit()}>{saving ? "Đang tạo..." : "Tạo đơn và giao hàng"}</button>
      </div>
    </main>
  );
}
