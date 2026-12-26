"use client";

import CustomerProfileCard from "./CustomerProfileCard";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MapPin,
  Save,
  User,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import {
  formatDateTime,
  formatVnd,
  getCustomerStatusMeta,
  getFulfillmentStatusMeta,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from "@/lib/format";
import type {
  AdminCustomerDto,
  CustomerGroup,
  OrderSummaryDto,
} from "@/lib/types";

export default function CustomerDetailClient({ customerId }: { customerId: number }) {
  const [customer, setCustomer] = useState<AdminCustomerDto | null>(null);
  const [allGroups, setAllGroups] = useState<CustomerGroup[]>([]);
  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Editable CRM fields
  const [status, setStatus] = useState("ACTIVE");
  const [note, setNote] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (Number.isNaN(customerId)) {
      setError("ID khách hàng không hợp lệ.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [detail, groups, ordersPage] = await Promise.all([
        adminApi.getCustomer(customerId),
        adminApi.listCustomerGroups().catch(() => [] as CustomerGroup[]),
        adminApi.listCustomerOrders(customerId, { page: 0, size: 50 }).catch(() => ({
          items: [] as OrderSummaryDto[],
          page: 0,
          size: 50,
          totalItems: 0,
          totalPages: 0,
        })),
      ]);
      setCustomer(detail);
      setAllGroups(groups);
      setOrders(ordersPage.items ?? []);
      setStatus(detail.status);
      setNote(detail.note ?? "");
      setMarketingConsent(Boolean(detail.marketingConsent));
      setSelectedGroupIds((detail.groups ?? []).map((g) => g.id));
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải hồ sơ khách hàng."
      );
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function toggleGroup(id: number) {
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);
    setSaving(true);
    try {
      const updated = await adminApi.updateCustomer(customerId, {
        status,
        note: note.trim() || null,
        marketingConsent,
        groupIds: selectedGroupIds,
      });
      setCustomer(updated);
      setSaveSuccess("Đã cập nhật hồ sơ khách hàng thành công.");
    } catch (err) {
      setSaveError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể cập nhật hồ sơ khách hàng."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-sm text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Đang tải hồ sơ khách hàng...</span>
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-6 text-sm text-red-900">
        <p className="font-semibold">Không thể tải hồ sơ khách hàng</p>
        <p className="mt-1">{error ?? "Không tìm thấy khách hàng."}</p>
        <Link
          href="/customers"
          className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-primary)] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Quay lại danh sách khách hàng
        </Link>
      </div>
    );
  }

  const stMeta = getCustomerStatusMeta(customer.status);

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/customers"
            aria-label="Quay lại danh sách khách hàng"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-[var(--text-primary)]">
                {customer.fullName}
              </h1>
              <span className={`rounded border px-2 py-0.5 text-xs font-medium ${stMeta.className}`}>
                {stMeta.label}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              ID #{customer.id} · {customer.phone}
              {customer.email ? ` · ${customer.email}` : ""} · Tạo lúc{" "}
              {formatDateTime(customer.createdAt)}
            </p>
          </div>
        </div>
      </header>

      <CustomerProfileCard customerId={customer.id} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Profile & Editable CRM Form */}
        <section className="space-y-6 lg:col-span-5">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
              <User className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="text-base font-semibold">Cập nhật ghi chú, trạng thái &amp; nhóm</h2>
            </div>

            {saveError && (
              <div role="alert" className="mt-4 flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
                <span>{saveError}</span>
              </div>
            )}

            {saveSuccess && (
              <div role="status" className="mt-4 flex items-start gap-2 rounded border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{saveSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label htmlFor="c-status" className="mb-1 block text-xs font-medium">
                  Trạng thái tài khoản
                </label>
                <select
                  id="c-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
                >
                  <option value="ACTIVE">Hoạt động (ACTIVE)</option>
                  <option value="INACTIVE">Tạm ngưng (INACTIVE)</option>
                  <option value="BLOCKED">Đã khóa (BLOCKED)</option>
                </select>
              </div>

              <div>
                <label htmlFor="c-note" className="mb-1 block text-xs font-medium">
                  Ghi chú nội bộ CRM
                </label>
                <textarea
                  id="c-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Sở thích độ cứng nệm, lưu ý giao hàng..."
                  className="w-full rounded border border-[var(--border-subtle)] p-2.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="c-consent" className="flex items-center gap-2 text-xs font-medium">
                  <input
                    id="c-consent"
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>Đồng ý nhận thông báo khuyến mại (Marketing Consent)</span>
                </label>
              </div>

              <div>
                <span className="mb-2 block text-xs font-medium">Nhóm khách hàng</span>
                {allGroups.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">Chưa có nhóm khách hàng nào.</p>
                ) : (
                  <div className="space-y-1.5 rounded border border-[var(--border-subtle)] bg-slate-50 p-3">
                    {allGroups.map((g) => (
                      <label
                        key={g.id}
                        htmlFor={`grp-chk-${g.id}`}
                        className="flex items-center gap-2 text-xs"
                      >
                        <input
                          id={`grp-chk-${g.id}`}
                          type="checkbox"
                          checked={selectedGroupIds.includes(g.id)}
                          onChange={() => toggleGroup(g.id)}
                          className="h-4 w-4"
                        />
                        <span className="font-medium text-[var(--text-primary)]">{g.name}</span>
                        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                          ({g.code})
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-2 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{saving ? "Đang lưu..." : "Lưu thay đổi"}</span>
              </button>
            </form>
          </div>

          {/* Addresses */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
              <MapPin className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="text-base font-semibold">
                Sổ địa chỉ ({(customer.addresses ?? []).length})
              </h2>
            </div>

            <div className="mt-3 space-y-3">
              {(customer.addresses ?? []).length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Khách hàng chưa lưu địa chỉ giao hàng nào.
                </p>
              ) : (
                customer.addresses!.map((addr) => (
                  <div
                    key={addr.id}
                    className="rounded border border-[var(--border-subtle)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {addr.recipientName} · {addr.phone}
                      </span>
                      {addr.defaultAddress && (
                        <span className="rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-900">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[var(--text-secondary)]">
                      {[addr.streetAddress, addr.ward, addr.district, addr.province]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Right: Purchase History */}
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <ClipboardList className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <h2 className="text-base font-semibold">
              Lịch sử mua hàng ({orders.length} đơn)
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="px-4 py-2.5 font-medium">Mã đơn</th>
                  <th className="px-4 py-2.5 font-medium">Đơn hàng</th>
                  <th className="px-4 py-2.5 font-medium">Thanh toán</th>
                  <th className="px-4 py-2.5 font-medium">Giao vận</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tổng tiền</th>
                  <th className="px-4 py-2.5 font-medium">Ngày đặt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                      Khách hàng chưa có đơn hàng nào.
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => {
                    const os = getOrderStatusMeta(o.orderStatus);
                    const ps = getPaymentStatusMeta(o.paymentStatus);
                    const fs = getFulfillmentStatusMeta(o.fulfillmentStatus);
                    return (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                          <Link
                            href={`/orders/${o.id}`}
                            className="text-[var(--brand-primary)] hover:underline"
                          >
                            {o.orderCode}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-medium ${os.className}`}>
                            {os.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-medium ${ps.className}`}>
                            {ps.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-medium ${fs.className}`}>
                            {fs.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold">
                          {formatVnd(o.totalVnd)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                          {formatDateTime(o.createdAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
