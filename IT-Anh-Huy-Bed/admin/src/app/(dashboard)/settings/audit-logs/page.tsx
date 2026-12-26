"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  ScrollText,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { formatDateTime, summarizeJson } from "@/lib/format";
import type { AuditLog } from "@/lib/types";

const ENTITY_TYPES = [
  "",
  "CATEGORY",
  "PRODUCT",
  "PRODUCT_VARIANT",
  "PRODUCT_IMAGE",
  "INVENTORY_BALANCE",
  "ORDER",
  "FULFILLMENT",
  "CUSTOMER",
  "CUSTOMER_GROUP",
  "STAFF_USER",
];

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);

  const [entityType, setEntityType] = useState("");
  const [actionInput, setActionInput] = useState("");
  const [appliedAction, setAppliedAction] = useState("");
  const [actorIdInput, setActorIdInput] = useState("");
  const [appliedActorId, setAppliedActorId] = useState("");

  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAuditLogs({
        entityType: entityType || undefined,
        action: appliedAction || undefined,
        actorId: appliedActorId ? Number(appliedActorId) : undefined,
        page,
        size: 25,
      });
      setLogs(res.items ?? []);
      setTotalItems(res.totalItems ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải nhật ký thao tác hệ thống."
      );
    } finally {
      setLoading(false);
    }
  }, [entityType, appliedAction, appliedActorId, page]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  function handleFilter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(0);
    setAppliedAction(actionInput.trim());
    setAppliedActorId(actorIdInput.trim());
  }

  return (
    <main className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex items-center gap-2.5">
          <ScrollText className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-primary)]">
              Nhật ký thao tác hệ thống (AuditLog)
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Truy vết bất biến mọi thay đổi quản trị (ai làm, lúc nào, trước &amp; sau khi sửa).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </header>

      {/* Filters */}
      <form
        onSubmit={handleFilter}
        className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-12"
      >
        <div className="lg:col-span-3">
          <label htmlFor="al-entity" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Đối tượng (EntityType)
          </label>
          <select
            id="al-entity"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(0);
            }}
            className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
          >
            {ENTITY_TYPES.map((et) => (
              <option key={et || "ALL"} value={et}>
                {et || "Tất cả đối tượng"}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-4">
          <label htmlFor="al-action" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Hành động (Action)
          </label>
          <input
            id="al-action"
            type="text"
            value={actionInput}
            onChange={(e) => setActionInput(e.target.value)}
            placeholder="PRODUCT_UPDATE, INVENTORY_PURCHASE_IN..."
            className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 font-mono text-xs"
          />
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="al-actor" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Actor ID (Nhân viên)
          </label>
          <input
            id="al-actor"
            type="number"
            min={1}
            value={actorIdInput}
            onChange={(e) => setActorIdInput(e.target.value)}
            placeholder="Ví dụ: 1"
            className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
          />
        </div>

        <div className="flex items-end lg:col-span-2">
          <button
            type="submit"
            className="h-9 w-full rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
          >
            Lọc nhật ký
          </button>
        </div>
      </form>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <span>
            Tổng số: <strong className="text-[var(--text-primary)]">{totalItems}</strong> bản ghi
          </span>
          <span>
            Trang {totalPages > 0 ? page + 1 : 0} / {totalPages}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="px-4 py-2.5 font-medium">Thời gian</th>
                <th className="px-4 py-2.5 font-medium">Người thực hiện</th>
                <th className="px-4 py-2.5 font-medium">Hành động</th>
                <th className="px-4 py-2.5 font-medium">Đối tượng</th>
                <th className="px-4 py-2.5 font-medium">Trước / Sau (Summary)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Đang tải nhật ký...
                    </span>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    Không có bản ghi nhật ký nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isExpanded = expandedId === log.id;
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setExpandedId(isExpanded ? null : log.id)}
                      className="cursor-pointer align-top hover:bg-slate-50"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                        <div>{formatDateTime(log.createdAt)}</div>
                        {log.ipAddress && (
                          <div className="font-mono text-[11px]">{log.ipAddress}</div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs">
                        <span className="font-medium text-[var(--text-primary)]">
                          {log.actorType}
                        </span>
                        {log.actorId != null && (
                          <span className="ml-1 font-mono text-[var(--text-secondary)]">
                            #{log.actorId}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span className="inline-block rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-800">
                          {log.action}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs">
                        {log.entityType}
                        {log.entityId ? ` #${log.entityId}` : ""}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        {!isExpanded ? (
                          <div className="space-y-0.5">
                            <div>
                              <strong className="text-[var(--text-primary)]">Before:</strong>{" "}
                              {summarizeJson(log.beforeJson, 80)}
                            </div>
                            <div>
                              <strong className="text-[var(--text-primary)]">After:</strong>{" "}
                              {summarizeJson(log.afterJson, 80)}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div>
                              <p className="font-sans text-[11px] font-semibold text-[var(--text-primary)]">
                                Before JSON:
                              </p>
                              <pre className="mt-1 max-h-48 overflow-auto rounded bg-slate-900 p-2 text-[11px] text-slate-100">
                                {log.beforeJson != null
                                  ? JSON.stringify(log.beforeJson, null, 2)
                                  : "null"}
                              </pre>
                            </div>
                            <div>
                              <p className="font-sans text-[11px] font-semibold text-[var(--text-primary)]">
                                After JSON:
                              </p>
                              <pre className="mt-1 max-h-48 overflow-auto rounded bg-slate-900 p-2 text-[11px] text-slate-100">
                                {log.afterJson != null
                                  ? JSON.stringify(log.afterJson, null, 2)
                                  : "null"}
                              </pre>
                            </div>
                          </div>
                        )}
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
      </section>
    </main>
  );
}
