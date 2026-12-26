"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Tag,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { formatDateTime, formatVnd, getCustomerStatusMeta } from "@/lib/format";
import GroupRulesPanel from "@/components/customers/GroupRulesPanel";
import DebtorsPanel from "@/components/customers/DebtorsPanel";
import type { AdminCustomerDto, CustomerGroup } from "@/lib/types";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<AdminCustomerDto[]>([]);
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [groupId, setGroupId] = useState("");
  const [status, setStatus] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create group form
  const [groupCode, setGroupCode] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupSuccess, setGroupSuccess] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    try {
      const list = await adminApi.listCustomerGroups();
      setGroups(list);
    } catch {
      // non-blocking
    }
  }, []);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listCustomers({
        q: appliedSearch || undefined,
        groupId: groupId ? Number(groupId) : undefined,
        status: status || undefined,
        page,
        size: 20,
      });
      setCustomers(res.items ?? []);
      setTotalItems(res.totalItems ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải danh sách khách hàng."
      );
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, groupId, status, page]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(0);
    setAppliedSearch(searchInput.trim());
  }

  async function handleCreateGroup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGroupError(null);
    setGroupSuccess(null);

    if (!groupCode.trim() || !groupName.trim()) {
      setGroupError("Mã nhóm và tên nhóm là bắt buộc.");
      return;
    }

    setCreatingGroup(true);
    try {
      const created = await adminApi.createCustomerGroup({
        code: groupCode.trim().toUpperCase(),
        name: groupName.trim(),
        description: groupDesc.trim() || undefined,
        groupType: "MANUAL",
      });
      setGroupCode("");
      setGroupName("");
      setGroupDesc("");
      setGroupSuccess(`Đã tạo nhóm khách hàng "${created.name}" (${created.code}).`);
      await loadGroups();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 409) {
        setGroupError(`Mã nhóm đã tồn tại (409): ${err.detail}`);
      } else {
        setGroupError(
          err instanceof AdminApiError ? err.detail : "Không thể tạo nhóm khách hàng."
        );
      }
    } finally {
      setCreatingGroup(false);
    }
  }

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Khách hàng &amp; Phân nhóm CRM
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Tra cứu hồ sơ khách hàng, phân nhóm tiếp thị và theo dõi lịch sử mua hàng.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadCustomers()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Customer Group Panel */}
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-4">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
            <Tag className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Nhóm khách hàng ({groups.length})
            </h2>
          </div>

          {groupError && (
            <div role="alert" className="mt-3 flex items-start gap-2 rounded border border-red-300 bg-red-50 p-2.5 text-xs text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
              <span>{groupError}</span>
            </div>
          )}

          {groupSuccess && (
            <div role="status" className="mt-3 flex items-start gap-2 rounded border border-emerald-300 bg-emerald-50 p-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{groupSuccess}</span>
            </div>
          )}

          <form onSubmit={handleCreateGroup} className="mt-4 space-y-3">
            <div>
              <label htmlFor="grp-code" className="mb-1 block text-xs font-medium">
                Mã nhóm (duy nhất) *
              </label>
              <input
                id="grp-code"
                type="text"
                required
                value={groupCode}
                onChange={(e) => setGroupCode(e.target.value)}
                placeholder="VIP_SHOWROOM"
                className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 font-mono text-xs"
              />
            </div>

            <div>
              <label htmlFor="grp-name" className="mb-1 block text-xs font-medium">
                Tên nhóm *
              </label>
              <input
                id="grp-name"
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Khách hàng VIP Showroom"
                className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="grp-desc" className="mb-1 block text-xs font-medium">
                Mô tả
              </label>
              <input
                id="grp-desc"
                type="text"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Điều kiện hoặc ghi chú nhóm..."
                className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={creatingGroup}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded bg-[var(--brand-primary)] px-4 text-xs font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{creatingGroup ? "Đang tạo..." : "Tạo nhóm khách hàng"}</span>
            </button>
          </form>

          <GroupRulesPanel
            key={groups.length}
            onFilter={(id) => {
              setGroupId(String(id));
              setPage(0);
            }}
            onChanged={() => void loadCustomers()}
          />
        </section>

        {/* Customer List */}
        <section className="space-y-4 lg:col-span-8">
          <DebtorsPanel />
          <form
            onSubmit={handleSearchSubmit}
            className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12"
          >
            <div className="sm:col-span-5">
              <label htmlFor="cust-q" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Tìm theo tên, SĐT, email
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                  aria-hidden="true"
                />
                <input
                  id="cust-q"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tên khách hàng, 090..., email..."
                  className="h-9 w-full rounded border border-[var(--border-subtle)] pl-9 pr-3 text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="cust-grp" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Nhóm khách
              </label>
              <select
                id="cust-grp"
                value={groupId}
                onChange={(e) => {
                  setGroupId(e.target.value);
                  setPage(0);
                }}
                className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
              >
                <option value="">Tất cả nhóm</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cust-status" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Trạng thái
              </label>
              <select
                id="cust-status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(0);
                }}
                className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
              >
                <option value="">Tất cả</option>
                <option value="ACTIVE">Hoạt động</option>
                <option value="INACTIVE">Tạm ngưng</option>
                <option value="BLOCKED">Đã khóa</option>
              </select>
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                className="h-9 w-full rounded bg-[var(--brand-primary)] px-3 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
              >
                Lọc
              </button>
            </div>
          </form>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
              <span>
                Tổng số: <strong className="text-[var(--text-primary)]">{totalItems}</strong> khách hàng
              </span>
              <span>
                Trang {totalPages > 0 ? page + 1 : 0} / {totalPages}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="px-4 py-2.5 font-medium">Khách hàng</th>
                    <th className="px-4 py-2.5 font-medium">Địa chỉ</th>
                    <th className="px-4 py-2.5 text-right font-medium">Số đơn</th>
                    <th className="px-4 py-2.5 text-right font-medium">Đã mua</th>
                    <th className="px-4 py-2.5 text-right font-medium">Công nợ</th>
                    <th className="px-4 py-2.5 font-medium">Đơn gần nhất</th>
                    <th className="px-4 py-2.5 font-medium">Nhóm</th>
                    <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                    <th className="px-4 py-2.5 text-right font-medium">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Đang tải khách hàng...
                        </span>
                      </td>
                    </tr>
                  ) : customers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                        Không tìm thấy khách hàng nào.
                      </td>
                    </tr>
                  ) : (
                    customers.map((c) => {
                      const st = getCustomerStatusMeta(c.status);
                      return (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <Link
                              href={`/customers/${c.id}`}
                              className="font-medium text-[var(--brand-primary)] hover:underline"
                            >
                              {c.fullName}
                            </Link>
                            <div className="text-xs text-[var(--text-secondary)]">
                              {c.phone}
                              {c.email ? ` · ${c.email}` : ""}
                            </div>
                            {c.registered === false && (
                              <span className="mt-1 inline-block whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">Khách vãng lai</span>
                            )}
                            {c.tags && c.tags.split(",").map((t) => (
                              <span key={t} className="ml-1 mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-900 ring-1 ring-amber-200">{t}</span>
                            ))}
                          </td>
                          <td className="max-w-[260px] px-4 py-2.5 text-xs">{c.lastAddress ?? c.addresses?.[0]?.streetAddress ?? "—"}</td>
                          <td className="px-4 py-2.5 text-right">{c.orderCount ?? 0}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">{formatVnd(c.totalSpentVnd ?? 0)}</td>
                          <td className={`whitespace-nowrap px-4 py-2.5 text-right ${(c.debtVnd ?? 0) > 0 ? "font-semibold text-red-700" : "text-[var(--text-secondary)]"}`}>{(c.debtVnd ?? 0) > 0 ? formatVnd(c.debtVnd) : "—"}</td>
                          <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">{c.lastOrderAt ? formatDateTime(c.lastOrderAt) : "—"}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {(c.groups ?? []).length === 0 ? (
                                <span className="text-xs text-[var(--text-secondary)]">—</span>
                              ) : (
                                c.groups.map((g) => (
                                  <span
                                    key={g.id}
                                    className="whitespace-nowrap rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-900"
                                  >
                                    {g.name}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${st.className}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Link
                              href={`/customers/${c.id}`}
                              aria-label={`Xem hồ sơ ${c.fullName}`}
                              className="inline-flex h-8 whitespace-nowrap items-center gap-1 rounded border border-[var(--border-subtle)] px-2.5 text-xs font-medium hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Hồ sơ</span>
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3">
                <button
                  type="button"
                  disabled={page <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Trang trước
                </button>
                <span className="text-xs text-[var(--text-secondary)]">
                  Trang {page + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
                >
                  Trang sau
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
