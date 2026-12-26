"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDownUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  PackageCheck,
  RefreshCw,
} from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { opsApi } from "@/lib/ops-api";
import LotsPanel from "@/components/inventory/LotsPanel";
import { formatDateTime, formatVnd, getMovementTypeMeta } from "@/lib/format";
import StockTabs from "@/components/stock/StockTabs";
import { DatePicker } from "@/components/ux/DatePicker";
import type {
  BalanceDto,
  Branch,
  InventoryMovement,
  MovementType,
  Warehouse,
} from "@/lib/types";

const RECORDABLE_MOVEMENTS: Array<{ value: MovementType; label: string; hint: string }> = [
  { value: "PURCHASE_IN", label: "Nhập mua hàng (PURCHASE_IN)", hint: "Nhập số dương (+)" },
  { value: "STOCKTAKE_ADJUST", label: "Điều chỉnh kiểm kê (STOCKTAKE_ADJUST)", hint: "Số dương (+) hoặc âm (-)" },
  { value: "FULFILL_OUT", label: "Xuất đóng gói (FULFILL_OUT)", hint: "Nhập số lượng xuất" },
];

export default function InventoryPage() {
  const [activeTab, setActiveTab] = useState<"balances" | "movements">("balances");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [branchId, setBranchId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [variantFilter, setVariantFilter] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("lowStock")) setLowStockOnly(true);
  }, []);
  const [movementTypeFilter, setMovementTypeFilter] = useState("");

  // Balances state
  const [balances, setBalances] = useState<BalanceDto[]>([]);
  const [balPage, setBalPage] = useState(0);
  const [balTotalPages, setBalTotalPages] = useState(0);
  const [balTotalItems, setBalTotalItems] = useState(0);
  const [loadingBal, setLoadingBal] = useState(true);
  const [balError, setBalError] = useState<string | null>(null);

  // Movements state
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [movPage, setMovPage] = useState(0);
  const [movTotalPages, setMovTotalPages] = useState(0);
  const [movTotalItems, setMovTotalItems] = useState(0);
  const [loadingMov, setLoadingMov] = useState(false);
  const [movError, setMovError] = useState<string | null>(null);

  // Record movement form
  const [formWarehouseId, setFormWarehouseId] = useState("");
  const [formVariantId, setFormVariantId] = useState("");
  const [formMovementType, setFormMovementType] = useState<MovementType>("PURCHASE_IN");
  const [formDelta, setFormDelta] = useState("1");
  const [formRefType, setFormRefType] = useState("");
  const [formRefId, setFormRefId] = useState("");
  const [formNote, setFormNote] = useState("");
  const [formLot, setFormLot] = useState("");
  const [formExpires, setFormExpires] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    void adminApi
      .listBranches()
      .then(setBranches)
      .catch(() => {
        // non-blocking
      });
  }, []);

  useEffect(() => {
    const bId = branchId ? Number(branchId) : undefined;
    void adminApi
      .listWarehouses(bId)
      .then((list) => {
        setWarehouses(list);
        if (list.length > 0 && !formWarehouseId) {
          setFormWarehouseId(String(list[0].id));
        }
      })
      .catch(() => {
        setWarehouses([]);
      });
  }, [branchId, formWarehouseId]);

  const loadBalances = useCallback(async () => {
    setLoadingBal(true);
    setBalError(null);
    try {
      const res = await adminApi.listInventoryBalances({
        branchId: branchId ? Number(branchId) : undefined,
        warehouseId: warehouseId ? Number(warehouseId) : undefined,
        variantId: variantFilter.trim() ? Number(variantFilter.trim()) : undefined,
        lowStockOnly,
        threshold: 5,
        page: balPage,
        size: 20,
      });
      setBalances(res.items ?? []);
      setBalTotalItems(res.totalItems ?? 0);
      setBalTotalPages(res.totalPages ?? 0);
    } catch (err) {
      setBalError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải số dư tồn kho."
      );
    } finally {
      setLoadingBal(false);
    }
  }, [branchId, warehouseId, variantFilter, lowStockOnly, balPage]);

  const loadMovements = useCallback(async () => {
    setLoadingMov(true);
    setMovError(null);
    try {
      const res = await adminApi.listInventoryMovements({
        warehouseId: warehouseId ? Number(warehouseId) : undefined,
        variantId: variantFilter.trim() ? Number(variantFilter.trim()) : undefined,
        movementType: movementTypeFilter ? (movementTypeFilter as MovementType) : undefined,
        page: movPage,
        size: 20,
      });
      setMovements(res.items ?? []);
      setMovTotalItems(res.totalItems ?? 0);
      setMovTotalPages(res.totalPages ?? 0);
    } catch (err) {
      setMovError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể tải lịch sử biến động tồn kho."
      );
    } finally {
      setLoadingMov(false);
    }
  }, [warehouseId, variantFilter, movementTypeFilter, movPage]);

  useEffect(() => {
    if (activeTab === "balances") {
      void loadBalances();
    } else {
      void loadMovements();
    }
  }, [activeTab, loadBalances, loadMovements]);

  async function handleRecordMovement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const whId = Number(formWarehouseId);
    const delta = Number.parseInt(formDelta, 10);
    // accept a variant id, a SKU or a scanned barcode
    let varId = /^\d{1,9}$/.test(formVariantId.trim()) ? Number(formVariantId) : 0;
    if (!varId && formVariantId.trim()) {
      const term = formVariantId.trim();
      const hits = await opsApi.searchVariants(term).catch(() => []);
      const exact = hits.find((h) => h.barcode === term || h.sku.toLowerCase() === term.toLowerCase()) ?? (hits.length === 1 ? hits[0] : undefined);
      varId = exact?.variantId ?? 0;
    }

    if (!whId || !varId || Number.isNaN(delta) || delta === 0) {
      setFormError("Vui lòng chọn kho, nhập SKU / mã vạch / ID hợp lệ và số lượng khác 0.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await adminApi.recordInventoryMovement({
        warehouseId: whId,
        variantId: varId,
        movementType: formMovementType,
        quantityDelta: delta,
        referenceType: formRefType.trim() || undefined,
        referenceId: formRefId.trim() || undefined,
        note: formNote.trim() || undefined,
        lotCode: formLot.trim() || undefined,
        expiresOn: formExpires || undefined,
      });
      setFormLot("");
      setFormExpires("");
      setFormSuccess(
        `Đã ghi nhận ${formMovementType} cho Variant #${updated.variantId} tại kho ${updated.warehouseCode || `#${updated.warehouseId}`}. Tồn mới: onHand=${updated.onHand}, available=${updated.available}.`
      );
      setFormNote("");
      setFormRefId("");
      await loadBalances();
      if (activeTab === "movements") {
        await loadMovements();
      }
    } catch (err) {
      setFormError(
        err instanceof AdminApiError
          ? err.detail
          : "Không thể ghi nhận biến động tồn kho."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const warehouseMap = new Map(warehouses.map((w) => [w.id, `${w.code} — ${w.name}`]));

  return (
    <main className="space-y-6">
      <StockTabs />
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            Tồn kho
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Tồn thực tế, đang giữ cho đơn, còn bán được, giá vốn và giá trị tồn của từng sản phẩm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (activeTab === "balances" ? void loadBalances() : void loadMovements())}
          className="inline-flex h-9 items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </header>

      {/* Record Stock Movement Form */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
          <ArrowDownUp className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Ghi nhận biến động tồn kho
          </h2>
        </div>

        {formError && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        {formSuccess && (
          <div role="status" className="mt-4 flex items-start gap-2 rounded border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{formSuccess}</span>
          </div>
        )}

        <form onSubmit={handleRecordMovement} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <label htmlFor="mv-wh" className="mb-1 block text-xs font-medium">
              Kho *
            </label>
            <select
              id="mv-wh"
              required
              value={formWarehouseId}
              onChange={(e) => setFormWarehouseId(e.target.value)}
              className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
            >
              <option value="">— Chọn kho —</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mv-var" className="mb-1 block text-xs font-medium">
              SKU / mã vạch / ID *
            </label>
            <input
              id="mv-var"
              type="text"
              required
              value={formVariantId}
              onChange={(e) => setFormVariantId(e.target.value)}
              placeholder="Quét mã vạch"
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="mv-type" className="mb-1 block text-xs font-medium">
              Loại biến động *
            </label>
            <select
              id="mv-type"
              value={formMovementType}
              onChange={(e) => setFormMovementType(e.target.value as MovementType)}
              className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
            >
              {RECORDABLE_MOVEMENTS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mv-qty" className="mb-1 block text-xs font-medium">
              Số lượng (Delta) *
            </label>
            <input
              id="mv-qty"
              type="number"
              required
              value={formDelta}
              onChange={(e) => setFormDelta(e.target.value)}
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mv-ref" className="mb-1 block text-xs font-medium">
              Mã chứng từ
            </label>
            <input
              id="mv-ref"
              type="text"
              value={formRefId}
              onChange={(e) => setFormRefId(e.target.value)}
              placeholder="PO-2026-001"
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="mv-reftype" className="mb-1 block text-xs font-medium">
              Loại chứng từ
            </label>
            <input
              id="mv-reftype"
              type="text"
              value={formRefType}
              onChange={(e) => setFormRefType(e.target.value)}
              placeholder="PURCHASE_ORDER / STOCKTAKE"
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mv-lot" className="mb-1 block text-xs font-medium">Số lô</label>
            <input id="mv-lot" type="text" value={formLot} onChange={(e) => setFormLot(e.target.value)} placeholder="LO-2612"
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm" />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mv-exp" className="mb-1 block text-xs font-medium">Hạn dùng</label>
            <DatePicker id="mv-exp" aria-label="Hạn dùng" clearable value={formExpires} onChange={setFormExpires}
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm" />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="mv-note" className="mb-1 block text-xs font-medium">
              Ghi chú lý do
            </label>
            <input
              id="mv-note"
              type="text"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="Nhập lô mới từ nhà cung cấp / kiểm kê cuối ngày..."
              className="h-9 w-full rounded border border-[var(--border-subtle)] px-2.5 text-sm"
            />
          </div>

          <div className="flex items-end lg:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="h-9 w-full rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {submitting ? "Đang ghi..." : "Ghi sổ kho"}
            </button>
          </div>
        </form>
      </section>

      {/* Filters & Tabs */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 pt-3">
          <div className="flex gap-2" role="tablist" aria-label="Chế độ xem tồn kho">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "balances"}
              onClick={() => setActiveTab("balances")}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-medium ${
                activeTab === "balances"
                  ? "border-[var(--brand-primary)] text-[var(--brand-primary)]"
                  : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              <span>Số dư tồn kho ({balTotalItems})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "movements"}
              onClick={() => setActiveTab("movements")}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-medium ${
                activeTab === "movements"
                  ? "border-[var(--brand-primary)] text-[var(--brand-primary)]"
                  : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <History className="h-4 w-4" aria-hidden="true" />
              <span>Lịch sử biến động ({movTotalItems})</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid gap-3 border-b border-[var(--border-subtle)] bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="inv-branch" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Chi nhánh
            </label>
            <select
              id="inv-branch"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setWarehouseId("");
                setBalPage(0);
              }}
              className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
            >
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inv-wh" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Kho
            </label>
            <select
              id="inv-wh"
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setBalPage(0);
                setMovPage(0);
              }}
              className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
            >
              <option value="">Tất cả kho</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inv-var" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Lọc theo Variant ID
            </label>
            <input
              id="inv-var"
              type="number"
              min={1}
              value={variantFilter}
              onChange={(e) => {
                setVariantFilter(e.target.value);
                setBalPage(0);
                setMovPage(0);
              }}
              placeholder="Nhập Variant ID..."
              className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
            />
          </div>

          {activeTab === "balances" ? (
            <div className="flex items-end pb-1.5">
              <label htmlFor="inv-lowstock" className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <input
                  id="inv-lowstock"
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => {
                    setLowStockOnly(e.target.checked);
                    setBalPage(0);
                  }}
                  className="h-4 w-4"
                />
                <span>Chỉ hiện SKU sắp hết tồn (&le; 5)</span>
              </label>
            </div>
          ) : (
            <div>
              <label htmlFor="inv-mtype" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Loại biến động
              </label>
              <select
                id="inv-mtype"
                value={movementTypeFilter}
                onChange={(e) => {
                  setMovementTypeFilter(e.target.value);
                  setMovPage(0);
                }}
                className="h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm"
              >
                <option value="">Tất cả loại</option>
                <option value="PURCHASE_IN">PURCHASE_IN</option>
                <option value="STOCKTAKE_ADJUST">STOCKTAKE_ADJUST</option>
                <option value="FULFILL_OUT">FULFILL_OUT</option>
                <option value="RESERVE">RESERVE</option>
                <option value="RELEASE_RESERVE">RELEASE_RESERVE</option>
                <option value="TRANSFER_IN">TRANSFER_IN</option>
                <option value="TRANSFER_OUT">TRANSFER_OUT</option>
                <option value="RETURN_RESTOCK">RETURN_RESTOCK</option>
              </select>
            </div>
          )}
        </div>

        {/* Balances Table */}
        {activeTab === "balances" && (
          <>
            {balError && (
              <div role="alert" className="m-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
                {balError}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="px-4 py-2.5 font-medium">Kho</th>
                    <th className="px-4 py-2.5 font-medium">Sản phẩm / SKU</th>
                    <th className="px-4 py-2.5 text-right font-medium">Tồn thực tế</th>
                    <th className="px-4 py-2.5 text-right font-medium">Đang giữ cho đơn</th>
                    <th className="px-4 py-2.5 text-right font-medium">Còn bán được</th>
                    <th className="px-4 py-2.5 text-right font-medium">Giá vốn</th>
                    <th className="px-4 py-2.5 text-right font-medium">Giá bán</th>
                    <th className="px-4 py-2.5 text-right font-medium">Giá trị tồn</th>
                    <th className="px-4 py-2.5 font-medium">Cập nhật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {loadingBal ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Đang tải số dư tồn kho...
                        </span>
                      </td>
                    </tr>
                  ) : balances.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                        Không có bản ghi tồn kho nào khớp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    balances.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-[var(--text-primary)]">
                            {b.warehouseName || `Kho #${b.warehouseId}`}
                          </div>
                          <div className="font-mono text-xs text-[var(--text-secondary)]">
                            {b.warehouseCode}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setFormWarehouseId(String(b.warehouseId));
                              setFormVariantId(String(b.variantId));
                            }}
                            className="font-mono text-xs font-semibold text-[var(--brand-primary)] hover:underline"
                          >
                            {b.sku ?? `Variant #${b.variantId}`}
                          </button>
                          {b.productName && (
                            <div className="text-xs text-[var(--text-secondary)]">{b.productName}{b.variantLabel ? ` · ${b.variantLabel}` : ""}</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium">{b.onHand}</td>
                        <td className="px-4 py-2.5 text-right text-[var(--text-secondary)]">{b.reserved}</td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold ${
                              b.available <= 5
                                ? "border-red-300 bg-red-50 text-red-900"
                                : "border-emerald-300 bg-emerald-50 text-emerald-900"
                            }`}
                          >
                            {b.available}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">{formatVnd(b.costVnd ?? 0)}</td>
                        <td className="px-4 py-2.5 text-right">{formatVnd(b.priceVnd ?? 0)}</td>
                        <td className="px-4 py-2.5 text-right font-medium">{formatVnd((b.costVnd ?? 0) * b.onHand)}</td>
                        <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                          {formatDateTime(b.updatedAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {balTotalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3">
                <button
                  type="button"
                  disabled={balPage <= 0}
                  onClick={() => setBalPage((p) => Math.max(0, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Trang trước
                </button>
                <span className="text-xs text-[var(--text-secondary)]">
                  Trang {balPage + 1} / {balTotalPages}
                </span>
                <button
                  type="button"
                  disabled={balPage + 1 >= balTotalPages}
                  onClick={() => setBalPage((p) => p + 1)}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
                >
                  Trang sau
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}

        {/* Movements Table */}
        {activeTab === "movements" && (
          <>
            {movError && (
              <div role="alert" className="m-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
                {movError}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-[var(--text-secondary)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="px-4 py-2.5 font-medium">Thời gian</th>
                    <th className="px-4 py-2.5 font-medium">Kho</th>
                    <th className="px-4 py-2.5 font-medium">Variant ID</th>
                    <th className="px-4 py-2.5 font-medium">Loại biến động</th>
                    <th className="px-4 py-2.5 text-right font-medium">Số lượng</th>
                    <th className="px-4 py-2.5 font-medium">Chứng từ / Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {loadingMov ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Đang tải lịch sử biến động...
                        </span>
                      </td>
                    </tr>
                  ) : movements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                        Chưa có biến động tồn kho nào.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => {
                      const meta = getMovementTypeMeta(m.movementType);
                      return (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                            {formatDateTime(m.createdAt)}
                          </td>
                          <td className="px-4 py-2.5 text-xs">
                            {warehouseMap.get(m.warehouseId) ?? `Kho #${m.warehouseId}`}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs">#{m.variantId}</td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${meta.className}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono text-xs font-semibold ${
                              m.quantityDelta > 0 ? "text-emerald-700" : "text-[var(--status-danger)]"
                            }`}
                          >
                            {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                            {(m.referenceType || m.referenceId) && (
                              <div className="font-mono text-[var(--text-primary)]">
                                {[m.referenceType, m.referenceId].filter(Boolean).join(" #")}
                              </div>
                            )}
                            <div>{m.note || "—"}</div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {movTotalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3">
                <button
                  type="button"
                  disabled={movPage <= 0}
                  onClick={() => setMovPage((p) => Math.max(0, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Trang trước
                </button>
                <span className="text-xs text-[var(--text-secondary)]">
                  Trang {movPage + 1} / {movTotalPages}
                </span>
                <button
                  type="button"
                  disabled={movPage + 1 >= movTotalPages}
                  onClick={() => setMovPage((p) => p + 1)}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[var(--border-subtle)] px-3 text-xs disabled:opacity-40"
                >
                  Trang sau
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
      <LotsPanel />
    </main>
  );
}
