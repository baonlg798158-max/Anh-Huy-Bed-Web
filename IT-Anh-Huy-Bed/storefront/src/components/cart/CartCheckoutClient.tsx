"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";
import {
  AlertCircle,
  ArrowRight,
  BedDouble,
  CheckCircle2,
  FileText,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import {
  ApiError,
  getCustomerToken,
  getMyAddresses,
  getMyProfile,
  getPaymentOptions,
  placeOrder,
  quoteCart,
  resolveMediaUrl,
} from "@/lib/api-client";
import { QrPaymentPanel } from "@/components/payment/QrPaymentPanel";
import { CouponTicket, type CouponStatus } from "@/components/ux/CouponTicket";
import { PaymentMethodCards } from "@/components/ux/PaymentMethodCards";
import {
  clearCart,
  removeFromCart,
  setCartQuantity,
  useCart,
} from "@/lib/cart";
import { getPendingCoupon, setPendingCoupon } from "@/lib/vouchers";
import { SavedVoucherChips } from "@/components/vouchers/SavedVoucherChips";
import { VIETNAM_PROVINCES } from "@/lib/provinces";
import { formatVnd } from "@/lib/format";
import type { CustomerAddress, PlacedOrder, Quote } from "@/lib/types";

const inputCls =
  "mt-1.5 h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-white px-3.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[var(--brand-primary)]";
const labelCls = "block text-sm font-medium text-[var(--text-primary)]";

function newKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

interface FormState {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  province: string;
  note: string;
  invoiceRequested: boolean;
  invoiceCompany: string;
  invoiceTaxCode: string;
  invoiceAddress: string;
  invoiceEmail: string;
}

const EMPTY_FORM: FormState = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  shippingAddress: "",
  province: "",
  note: "",
  invoiceRequested: false,
  invoiceCompany: "",
  invoiceTaxCode: "",
  invoiceAddress: "",
  invoiceEmail: "",
};

export function CartCheckoutClient() {
  const { items, ready } = useCart();
  const [promoCode, setPromoCode] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [placedPhone, setPlacedPhone] = useState("");
  const [qrEnabled, setQrEnabled] = useState(false);
  const [momoEnabled, setMomoEnabled] = useState(false);
  const [payment, setPayment] = useState<"QR" | "COD" | "MOMO">("COD");
  const [placedPayment, setPlacedPayment] = useState<"QR" | "COD" | "MOMO">("COD");

  useEffect(() => {
    getPaymentOptions()
      .then((o) => {
        setQrEnabled(o.qrEnabled);
        setMomoEnabled(Boolean(o.momoEnabled));
        if (o.qrEnabled) setPayment("QR");
      })
      .catch(() => setQrEnabled(false));
  }, []);

  useEffect(() => {
    const c = getPendingCoupon();
    if (c) setPromoCode(c);
  }, []);

  // Tự điền sẵn thông tin & địa chỉ mặc định nếu khách đã đăng nhập
  useEffect(() => {
    if (!getCustomerToken()) return;
    let alive = true;
    Promise.all([getMyProfile().catch(() => null), getMyAddresses().catch(() => [])]).then(
      ([prof, addrs]) => {
        if (!alive) return;
        const list = Array.isArray(addrs) ? addrs : [];
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) ?? list[0] ?? null;
        setForm((prev) => ({
          ...prev,
          customerName: prev.customerName || def?.recipientName || prof?.fullName || "",
          customerPhone: prev.customerPhone || def?.phone || prof?.phone || "",
          customerEmail: prev.customerEmail || prof?.email || "",
          province: prev.province || def?.province || "",
          shippingAddress:
            prev.shippingAddress ||
            (def
              ? [def.streetAddress, def.ward, def.district, def.province]
                  .filter(Boolean)
                  .join(", ")
              : ""),
        }));
      }
    );
    return () => {
      alive = false;
    };
  }, []);

  const idemKey = useRef<string>(newKey());

  const lines = useMemo(
    () => items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
    [items]
  );
  const linesKey = JSON.stringify(lines);
  const province = form.province.trim();

  useEffect(() => {
    if (!ready || lines.length === 0) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setQuoting(true);
      setQuoteError(null);
      try {
        const q = await quoteCart({
          lines,
          promotionCode: promoCode || undefined,
          province: province || undefined,
        });
        if (!cancelled) setQuote(q);
      } catch (err) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(
            err instanceof ApiError
              ? err.detail
              : "Chưa kết nối được máy chủ tính giá. Vui lòng thử lại."
          );
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, linesKey, promoCode, province]);

  useEffect(() => {
    idemKey.current = newKey();
  }, [linesKey, promoCode, province]);

  const couponStatus: CouponStatus = !promoCode
    ? "idle"
    : quoting
      ? "checking"
      : quote?.promotionCode && quote.promotionCode.toUpperCase() === promoCode
        ? "applied"
        : quote
          ? "invalid"
          : "checking";

  const couponPromo = quote?.promotions?.find(
    (p) => p.code && p.code.toUpperCase() === promoCode
  );
  const couponDiscount = couponPromo
    ? couponPromo.discountVnd + couponPromo.shippingDiscountVnd
    : quote?.discountVnd ?? 0;

  const quoteLineFor = (variantId: number) =>
    quote?.lines.find((l) => l.variantId === variantId);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const applySavedAddress = (addr: CustomerAddress) => {
    setForm((prev) => ({
      ...prev,
      customerName: addr.recipientName || prev.customerName,
      customerPhone: addr.phone || prev.customerPhone,
      province: addr.province || prev.province,
      shippingAddress: [
        addr.streetAddress,
        addr.ward,
        addr.district,
        addr.province,
      ]
        .filter(Boolean)
        .join(", "),
    }));
  };

  const validate = () => {
    const e: Partial<Record<keyof FormState, string>> = {};
    if (!form.customerName.trim()) e.customerName = "Vui lòng nhập họ tên người nhận.";
    if (!/^[0-9+\s.-]{9,15}$/.test(form.customerPhone.trim())) {
      e.customerPhone = "Số điện thoại chưa đúng (9–15 chữ số).";
    }
    if (
      form.customerEmail.trim() &&
      !/^\S+@\S+\.\S+$/.test(form.customerEmail.trim())
    ) {
      e.customerEmail = "Email chưa đúng định dạng.";
    }
    if (!form.shippingAddress.trim()) {
      e.shippingAddress = "Vui lòng nhập địa chỉ nhận hàng chi tiết.";
    }
    if (form.invoiceRequested) {
      if (!form.invoiceCompany.trim()) {
        e.invoiceCompany = "Vui lòng nhập tên đơn vị / cá nhân xuất hóa đơn.";
      }
      if (!form.invoiceTaxCode.trim()) {
        e.invoiceTaxCode = "Vui lòng nhập mã số thuế.";
      }
      if (
        form.invoiceEmail.trim() &&
        !/^\S+@\S+\.\S+$/.test(form.invoiceEmail.trim())
      ) {
        e.invoiceEmail = "Email nhận hóa đơn chưa hợp lệ.";
      }
    }
    return e;
  };

  const effectivePayment: "QR" | "COD" | "MOMO" =
    payment === "QR" && qrEnabled
      ? "QR"
      : payment === "MOMO" && momoEnabled
        ? "MOMO"
        : "COD";

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSubmitError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0 || lines.length === 0) return;

    const fullAddress =
      province && !form.shippingAddress.toLowerCase().includes(province.toLowerCase())
        ? `${form.shippingAddress.trim()}, ${province}`
        : form.shippingAddress.trim();

    setSubmitting(true);
    try {
      const order = await placeOrder(
        {
          lines,
          promotionCode: promoCode || undefined,
          province: province || undefined,
          customerName: form.customerName.trim(),
          customerPhone: form.customerPhone.trim(),
          customerEmail: form.customerEmail.trim() || undefined,
          shippingAddress: fullAddress,
          note: form.note.trim() || undefined,
          invoiceRequested: form.invoiceRequested,
          invoiceCompany: form.invoiceRequested
            ? form.invoiceCompany.trim()
            : undefined,
          invoiceTaxCode: form.invoiceRequested
            ? form.invoiceTaxCode.trim()
            : undefined,
          invoiceAddress: form.invoiceRequested
            ? form.invoiceAddress.trim() || undefined
            : undefined,
          invoiceEmail: form.invoiceRequested
            ? form.invoiceEmail.trim() || undefined
            : undefined,
        },
        idemKey.current,
        effectivePayment
      );
      setPlacedPhone(form.customerPhone.trim());
      setPlacedPayment(effectivePayment);
      setPlaced(order);
      clearCart();
      setPendingCoupon(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.detail
          : "Không gửi được đơn hàng, vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (placed) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center sm:px-6 md:py-16">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-6 shadow-[var(--shadow-xs)] sm:p-10">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bg-sprout-soft)] text-[var(--brand-sage)]">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="font-editorial mt-4 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[30px]">
            Đặt hàng thành công
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Mã đơn hàng của bạn:{" "}
            <strong className="rounded bg-[var(--bg-dawn-soft)] px-2 py-0.5 font-mono text-[var(--brand-primary)]">
              {placed.orderCode}
            </strong>
            .{" "}
            {placedPayment === "QR"
              ? "Quét mã VietQR bên dưới để hệ thống xác nhận tự động ngay khi tiền về."
              : placedPayment === "MOMO"
                ? "Quét mã hoặc chuyển khoản MoMo bên dưới để cửa hàng xác nhận đơn."
                : "Chuyên viên Ánh Huy Bed sẽ gọi xác nhận lịch giao hàng trong thời gian sớm nhất."}
          </p>

          {(placedPayment === "QR" || placedPayment === "MOMO") && (
            <div className="mt-6 text-left">
              <QrPaymentPanel
                orderCode={placed.orderCode}
                phone={placedPhone}
                method={placedPayment === "MOMO" ? "MOMO" : "BANK"}
              />
            </div>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={`/tra-cuu-don-hang?orderCode=${encodeURIComponent(placed.orderCode)}&phone=${encodeURIComponent(placedPhone)}`}
              className="btn-cta"
            >
              <span>Theo dõi hành trình đơn</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/san-pham" className="btn-line">
              Tiếp tục mua sắm
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (ready && items.length === 0) {
    return (
      <div className="mx-auto max-w-[var(--container-max)] px-4 py-12 sm:px-6 md:py-16 lg:px-8">
        <div className="mx-auto max-w-lg rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center shadow-[var(--shadow-xs)] sm:p-10">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]">
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="font-editorial mt-4 text-2xl font-semibold text-[var(--brand-primary)]">
            Giỏ hàng của bạn đang trống
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Hãy chọn mẫu chăn ga Tencel, Cotton hoặc nệm yêu thích rồi quay lại đây đặt hàng nhé.
          </p>
          <Link href="/san-pham" className="btn-cta mt-6">
            <span>Khám phá bộ sưu tập</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6 md:py-12 lg:px-10 2xl:px-14">
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--text-secondary)]">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-[var(--brand-primary)]">
              Trang chủ
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="font-medium text-[var(--brand-primary)]">
            Giỏ hàng &amp; Thanh toán
          </li>
        </ol>
      </nav>

      <div className="mt-4 border-b border-[var(--border-subtle)] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
          Đặt hàng an toàn &amp; minh bạch
        </p>
        <h1 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[30px]">
          Giỏ hàng &amp; Thanh toán
        </h1>
      </div>

      <form
        onSubmit={submit}
        noValidate
        className="mt-7 grid gap-8 lg:grid-cols-12"
      >
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.48, ease: SHOWROOM_EASE }}
          className="space-y-6 lg:col-span-7"
        >
          {/* 1. Cart Line Items */}
          <section
            aria-labelledby="cart-items-heading"
            className="rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6"
          >
            <h2
              id="cart-items-heading"
              className="text-base font-semibold text-[var(--brand-primary)]"
            >
              Sản phẩm đã chọn ({items.length})
            </h2>
            <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
              {items.map((item) => {
                const ql = quoteLineFor(item.variantId);
                const overStock = ql ? item.quantity > ql.available : false;
                const imgSrc = resolveMediaUrl(item.imageUrl);
                const displayLinePrice =
                  ql?.lineTotalVnd ??
                  (item.unitPriceVnd ? item.unitPriceVnd * item.quantity : null);

                return (
                  <li key={item.variantId} className="flex gap-4 py-4">
                    <Link
                      href={`/san-pham/${encodeURIComponent(item.productSlug)}`}
                      className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]"
                    >
                      {imgSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgSrc}
                          alt={item.productName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[var(--text-muted)]">
                          <BedDouble className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/san-pham/${encodeURIComponent(item.productSlug)}`}
                        className="line-clamp-2 text-sm font-bold text-[var(--brand-primary)] hover:text-[var(--brand-gold-deep)]"
                      >
                        {item.productName}
                      </Link>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {[item.sizeLabel, item.colorLabel, item.sku]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {overStock && (
                        <p className="mt-1 text-xs font-semibold text-[#991B1B]">
                          Kho hiện chỉ còn {ql?.available} sản phẩm có thể đặt.
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                          <button
                            type="button"
                            aria-label={`Giảm số lượng ${item.productName}`}
                            onClick={() =>
                              setCartQuantity(item.variantId, item.quantity - 1)
                            }
                            className="inline-flex h-9 w-9 items-center justify-center text-[var(--brand-primary)] hover:bg-white"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span
                            className="w-8 text-center text-xs font-bold"
                            aria-live="polite"
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Tăng số lượng ${item.productName}`}
                            onClick={() =>
                              setCartQuantity(item.variantId, item.quantity + 1)
                            }
                            className="inline-flex h-9 w-9 items-center justify-center text-[var(--brand-primary)] hover:bg-white"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[var(--brand-primary)]">
                            {displayLinePrice !== null
                              ? formatVnd(displayLinePrice)
                              : "…"}
                          </span>
                          <button
                            type="button"
                            aria-label={`Xóa ${item.productName} khỏi giỏ`}
                            onClick={() => removeFromCart(item.variantId)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[#FDF2EF] hover:text-[#991B1B]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 2. Delivery & Invoice Information (Includes Province, Email & VAT Invoice!) */}
          <section
            aria-labelledby="cart-shipping-heading"
            className="rounded-2xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6"
          >
            <h2
              id="cart-shipping-heading"
              className="text-base font-bold text-[var(--brand-primary)]"
            >
              Thông tin giao hàng
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Chọn đúng Tỉnh/Thành phố để hệ thống áp chuẩn phí giao hàng và ưu đãi theo khu vực.
            </p>

            {savedAddresses.length > 0 && (
              <div className="mt-3.5">
                <p className="flex items-center gap-1 text-xs font-semibold text-[var(--brand-gold-deep)]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Chọn nhanh từ sổ địa chỉ đã lưu:</span>
                </p>
                <div className="no-scrollbar mt-1.5 flex gap-2 overflow-x-auto pb-1">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-left text-xs transition hover:border-[var(--brand-primary)]"
                    >
                      <b className="text-[var(--brand-primary)]">
                        {addr.recipientName}
                      </b>{" "}
                      · {addr.province}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field id="c-name" label="Họ và tên người nhận *" error={errors.customerName}>
                <input
                  id="c-name"
                  autoComplete="name"
                  placeholder="Nguyễn Văn A"
                  value={form.customerName}
                  onChange={(e) => update("customerName", e.target.value)}
                  className={inputCls}
                />
              </Field>

              <Field id="c-phone" label="Số điện thoại *" error={errors.customerPhone}>
                <input
                  id="c-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09xxxxxxxx"
                  value={form.customerPhone}
                  onChange={(e) => update("customerPhone", e.target.value)}
                  className={inputCls}
                />
              </Field>

              <Field id="c-province" label="Tỉnh / Thành phố" error={errors.province}>
                <select
                  id="c-province"
                  value={form.province}
                  onChange={(e) => update("province", e.target.value)}
                  className={inputCls}
                >
                  <option value="">— Chọn Tỉnh / Thành phố —</option>
                  {VIETNAM_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                id="c-email"
                label="Email nhận xác nhận đơn (tùy chọn)"
                error={errors.customerEmail}
              >
                <input
                  id="c-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="ban@email.com"
                  value={form.customerEmail}
                  onChange={(e) => update("customerEmail", e.target.value)}
                  className={inputCls}
                />
              </Field>

              <div className="sm:col-span-2">
                <Field
                  id="c-address"
                  label="Địa chỉ nhận hàng chi tiết *"
                  error={errors.shippingAddress}
                >
                  <textarea
                    id="c-address"
                    rows={2}
                    autoComplete="street-address"
                    value={form.shippingAddress}
                    onChange={(e) => update("shippingAddress", e.target.value)}
                    className={`${inputCls} py-2.5`}
                    placeholder="Số nhà, tên đường, phường/xã, quận/huyện…"
                  />
                </Field>
              </div>

              <div className="sm:col-span-2">
                <Field id="c-note" label="Ghi chú giao & lắp đặt (tùy chọn)">
                  <input
                    id="c-note"
                    value={form.note}
                    onChange={(e) => update("note", e.target.value)}
                    className={inputCls}
                    placeholder="VD: Giao sau 18h, chung cư có thang hàng, hỗ trợ bọc nệm lên tầng 2…"
                  />
                </Field>
              </div>
            </div>

            {/* VAT Invoice Option */}
            <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={form.invoiceRequested}
                  onChange={(e) => update("invoiceRequested", e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                <FileText className="h-4 w-4 text-[var(--brand-gold-deep)]" aria-hidden="true" />
                <span>Yêu cầu xuất hóa đơn điện tử (VAT)</span>
              </label>

              <AnimatePresence initial={false}>
                {form.invoiceRequested && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.28, ease: SHOWROOM_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                      <Field
                        id="inv-company"
                        label="Tên công ty / đơn vị *"
                        error={errors.invoiceCompany}
                      >
                        <input
                          id="inv-company"
                          value={form.invoiceCompany}
                          onChange={(e) => update("invoiceCompany", e.target.value)}
                          className={inputCls}
                        />
                      </Field>
                      <Field
                        id="inv-tax"
                        label="Mã số thuế *"
                        error={errors.invoiceTaxCode}
                      >
                        <input
                          id="inv-tax"
                          value={form.invoiceTaxCode}
                          onChange={(e) => update("invoiceTaxCode", e.target.value)}
                          className={inputCls}
                        />
                      </Field>
                      <Field
                        id="inv-email"
                        label="Email nhận hóa đơn"
                        error={errors.invoiceEmail}
                      >
                        <input
                          id="inv-email"
                          type="email"
                          value={form.invoiceEmail}
                          onChange={(e) => update("invoiceEmail", e.target.value)}
                          placeholder={form.customerEmail || "ketoan@congty.vn"}
                          className={inputCls}
                        />
                      </Field>
                      <Field id="inv-addr" label="Địa chỉ đăng ký thuế">
                        <input
                          id="inv-addr"
                          value={form.invoiceAddress}
                          onChange={(e) => update("invoiceAddress", e.target.value)}
                          className={inputCls}
                        />
                      </Field>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        </motion.div>

        {/* 3. Sticky Order Summary & Payment Column (Slide in from right) */}
        <motion.aside
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.52, delay: 0.12, ease: SHOWROOM_EASE }}
          className="lg:col-span-5"
        >
          <div className="sticky top-[126px] rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h2 className="text-base font-semibold text-[var(--brand-primary)]">
              Tóm tắt đơn hàng
            </h2>

            <SavedVoucherChips
              current={promoCode}
              onPick={(c) => {
                const next = c === promoCode ? "" : c;
                setPromoCode(next);
                setPendingCoupon(next || null);
              }}
            />

            <div className="mt-3.5">
              <CouponTicket
                status={couponStatus}
                code={promoCode}
                promoName={
                  quote?.promotions?.find(
                    (p) => p.code && p.code.toUpperCase() === promoCode
                  )?.name
                }
                priceBefore={
                  quote
                    ? quote.totalVnd +
                      (couponStatus === "applied" ? couponDiscount : 0)
                    : null
                }
                priceAfter={quote ? quote.totalVnd : null}
                onApply={(c) => {
                  setPromoCode(c);
                  toast.success(`Đã áp dụng mã ${c}`);
                }}
                onRemove={() => {
                  setPromoCode("");
                  setPendingCoupon(null);
                  toast("Đã gỡ mã giảm giá");
                }}
              />
            </div>

            <dl className="mt-5 space-y-2.5 text-sm">
              <Row
                label="Tạm tính hàng hóa"
                value={quote ? formatVnd(quote.subtotalVnd) : "…"}
              />
              {quote && quote.discountVnd > 0 && (
                <Row
                  label="Ưu đãi giảm giá"
                  value={`− ${formatVnd(quote.discountVnd)}`}
                  accent
                />
              )}
              <Row
                label="Phí vận chuyển"
                value={
                  quote
                    ? quote.shippingFeeVnd - quote.shippingDiscountVnd <= 0
                      ? "Miễn phí"
                      : formatVnd(
                          quote.shippingFeeVnd - quote.shippingDiscountVnd
                        )
                    : "…"
                }
              />
              {quote && quote.taxVnd > 0 && (
                <Row
                  label="Trong đó thuế GTGT"
                  value={formatVnd(quote.taxVnd)}
                  muted
                />
              )}
            </dl>

            <div className="mt-4 flex items-end justify-between border-t border-[var(--border-subtle)] pt-4">
              <span className="text-sm font-bold text-[var(--brand-primary)]">
                Tổng thanh toán
              </span>
              <span className="text-2xl font-bold text-[var(--brand-primary)]">
                {quoting && !quote ? (
                  <Loader2
                    className="h-5 w-5 animate-spin"
                    aria-label="Đang tính"
                  />
                ) : quote ? (
                  formatVnd(quote.totalVnd)
                ) : (
                  "—"
                )}
              </span>
            </div>

            {quoteError && (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-[#FDF2EF] p-3 text-xs font-medium text-[#991B1B]">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{quoteError}</span>
              </p>
            )}

            {submitError && (
              <p
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl bg-[#FDF2EF] p-3 text-xs font-medium text-[#991B1B]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </p>
            )}

            <div className="mt-5">
              <PaymentMethodCards
                legend="Phương thức thanh toán"
                value={effectivePayment}
                onChange={setPayment}
                options={[
                  ...(qrEnabled
                    ? [
                        {
                          value: "QR" as const,
                          title: "Chuyển khoản VietQR tự động",
                          hint: "Quét mã QR đúng số tiền & nội dung — đơn xác nhận ngay khi tiền về.",
                          mark: "qr" as const,
                        },
                      ]
                    : []),
                  ...(momoEnabled
                    ? [
                        {
                          value: "MOMO" as const,
                          title: "Ví điện tử MoMo",
                          hint: "Quét mã QR MoMo hoặc chuyển tới số MoMo của cửa hàng.",
                          mark: "momo" as const,
                        },
                      ]
                    : []),
                  {
                    value: "COD" as const,
                    title: "Thanh toán khi nhận hàng (COD)",
                    hint: "Kiểm tra sản phẩm tại nhà rồi thanh toán tiền mặt hoặc chuyển khoản.",
                    mark: "cod" as const,
                  },
                ]}
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !quote}
              className="btn-cta mt-5 w-full disabled:cursor-not-allowed disabled:opacity-55"
            >
              {submitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Đang khởi tạo đơn hàng…"
                  : effectivePayment !== "COD"
                    ? "Đặt hàng & Nhận mã thanh toán"
                    : "Hoàn tất đặt hàng"}
              </span>
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-[var(--text-secondary)]">
              <ShieldCheck
                className="h-3.5 w-3.5 text-[var(--brand-sage)]"
                aria-hidden="true"
              />
              <span>Giá &amp; khuyến mãi do máy chủ xác thực chống sai lệch</span>
            </p>
          </div>
        </motion.aside>
      </form>
    </div>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelCls}>
        {label}
      </label>
      {children}
      {error && (
        <p className="mt-1 text-xs font-medium text-[#991B1B]">{error}</p>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  accent,
  muted,
}: {
  label: string;
  value: string;
  accent?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt
        className={
          muted ? "text-xs text-[var(--text-secondary)]" : "text-[var(--text-secondary)]"
        }
      >
        {label}
      </dt>
      <dd
        className={`font-semibold ${
          accent
            ? "text-[var(--brand-sage)]"
            : muted
              ? "text-xs text-[var(--text-secondary)]"
              : "text-[var(--text-primary)]"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
