"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Card, Notice, PageHeader, btnGhost, btnPrimary, errText, tdCls, thCls } from "@/components/ui/kit";
import { productFileApi, saveFile, type ImportResult } from "@/lib/product-file-api";

const ACTION: Record<string, { label: string; cls: string }> = {
  CREATE_PRODUCT: { label: "Tạo mới", cls: "bg-emerald-50 text-emerald-900 ring-emerald-200" },
  CREATE_VARIANT: { label: "Thêm phiên bản", cls: "bg-emerald-50 text-emerald-900 ring-emerald-200" },
  UPDATE: { label: "Cập nhật", cls: "bg-sky-50 text-sky-900 ring-sky-200" },
  UNCHANGED: { label: "Không đổi", cls: "bg-slate-100 text-slate-700 ring-slate-200" },
  ERROR: { label: "Lỗi", cls: "bg-red-50 text-red-800 ring-red-200" },
};

export default function ProductImportPage() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);

  async function check(f: File) {
    setFile(f);
    setResult(null);
    setMsg(null);
    setBusy(true);
    try {
      setResult(await productFileApi.import(f, false));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đọc được file.") });
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!file) return;
    setBusy(true);
    try {
      const r = await productFileApi.import(file, true);
      setResult(r);
      setMsg({ ok: true, text: `Đã nhập xong: tạo ${r.createProducts} sản phẩm, thêm ${r.createVariants} phiên bản, cập nhật ${r.updates} phiên bản.` });
      setFile(null);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không nhập được.") });
    } finally {
      setBusy(false);
    }
  }

  const rows = result ? (showAll ? result.rows : result.rows.filter((r) => r.action !== "UNCHANGED")) : [];
  const changes = result ? result.createVariants + result.updates : 0;

  return (
    <main className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/catalog/products" aria-label="Quay lại" className="inline-flex h-9 w-9 items-center justify-center rounded ring-1 ring-[var(--border-subtle)] hover:bg-slate-50"><ArrowLeft className="h-4 w-4" aria-hidden="true" /></Link>
        <PageHeader title="Nhập sản phẩm từ file Excel" subtitle="Dòng có SKU đã có sẽ được cập nhật. Dòng để trống SKU hoặc SKU mới sẽ tạo phiên bản mới, gom theo tên sản phẩm." />
      </div>
      <Card title="1. Chuẩn bị file">
        <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--text-secondary)]">
          <li>Tải file mẫu, hoặc xuất danh sách hiện tại rồi sửa trực tiếp trên file đó.</li>
          <li>Ô để trống thì giữ nguyên giá trị cũ. Mã vạch và SKU để trống sẽ được tự sinh.</li>
          <li>Cột Tồn kho chỉ để xem. Muốn đổi số lượng hãy dùng Nhập hàng hoặc Kiểm kho.</li>
          <li>Trạng thái: Đang bán, Nháp hoặc Ngừng bán. Cột Đang bán (phiên bản): Có hoặc Không.</li>
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={() => productFileApi.template().then(saveFile).catch((e) => setMsg({ ok: false, text: errText(e, "Không tải được file mẫu.") }))}>
            <Download className="h-4 w-4" aria-hidden="true" /> Tải file mẫu
          </button>
          <button type="button" className={btnGhost} onClick={() => productFileApi.export().then(saveFile).catch((e) => setMsg({ ok: false, text: errText(e, "Không xuất được.") }))}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Xuất danh sách hiện tại
          </button>
        </div>
      </Card>
      <Card title="2. Chọn file để kiểm tra">
        <input ref={input} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void check(f); e.target.value = ""; }} />
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => input.current?.click()}>
          <Upload className="h-4 w-4" aria-hidden="true" /> {busy && !result ? "Đang đọc file..." : "Chọn file .xlsx hoặc .csv"}
        </button>
        {file && <span className="ml-3 text-sm text-[var(--text-secondary)]">{file.name}</span>}
        <p className="mt-2 text-xs text-[var(--text-secondary)]">Hệ thống chỉ kiểm tra, chưa thay đổi gì cho đến khi bạn bấm “Nhập vào hệ thống”.</p>
      </Card>
      <Notice msg={msg} />
      {result && (
        <Card title="3. Kết quả kiểm tra">
          <div className="flex flex-wrap gap-4 text-sm">
            <span>Tổng <b>{result.total}</b> dòng</span>
            <span className="text-emerald-800">Tạo <b>{result.createProducts}</b> sản phẩm, thêm <b>{result.createVariants}</b> phiên bản</span>
            <span className="text-sky-800">Cập nhật <b>{result.updates}</b></span>
            <span className="text-[var(--text-secondary)]">Không đổi <b>{result.unchanged}</b></span>
            {result.errors > 0 && <span className="font-semibold text-red-700">{result.errors} dòng lỗi</span>}
          </div>
          {!result.applied && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" className={btnPrimary} disabled={busy || result.errors > 0 || changes === 0} onClick={() => void apply()}>
                {busy ? "Đang nhập..." : "Nhập vào hệ thống"}
              </button>
              {result.errors > 0 && <span className="text-sm text-red-700">Sửa các dòng lỗi trong file rồi chọn lại file.</span>}
              {result.errors === 0 && changes === 0 && <span className="text-sm text-[var(--text-secondary)]">File không có thay đổi nào.</span>}
            </div>
          )}
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Hiện cả dòng không đổi
          </label>
          {rows.length > 0 && (
            <div className="mt-2 max-h-[480px] overflow-auto">
              <table className="w-full">
                <thead className="sticky top-0 bg-white"><tr><th className={thCls}>Dòng</th><th className={thCls}>Kết quả</th><th className={thCls}>Sản phẩm</th><th className={thCls}>SKU</th><th className={thCls}>Chi tiết</th></tr></thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rows.map((r) => (
                    <tr key={r.row}>
                      <td className={`${tdCls} tabular-nums`}>{r.row}</td>
                      <td className={tdCls}><span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ${ACTION[r.action].cls}`}>{ACTION[r.action].label}</span></td>
                      <td className={tdCls}>{r.name ?? "—"}</td>
                      <td className={`${tdCls} font-mono text-xs`}>{r.sku ?? "tự sinh"}</td>
                      <td className={`${tdCls} ${r.action === "ERROR" ? "text-red-700" : "text-[var(--text-secondary)]"}`}>{r.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </main>
  );
}
