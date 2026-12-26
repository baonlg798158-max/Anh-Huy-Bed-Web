"use client";

import { useState } from "react";
import { Upload, X } from "lucide-react";
import { pricebookApi, type PriceImportResult } from "@/lib/pricebook-api";
import { formatVnd } from "@/lib/format";
import { Notice, btnGhost, btnPrimary, errText, tdCls, thCls } from "@/components/ui/kit";

/** Nhập file giá: chọn file → xem trước → áp dụng. listId có = nhập vào đúng bảng giá này. */
export default function PriceImportDialog({ listId, onClose, onDone }: { listId?: number; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PriceImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(apply: boolean) {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await pricebookApi.import(file, apply, listId);
      setPreview(r);
      if (r.applied) {
        setMsg({ ok: true, text: `Đã cập nhật ${r.updates} giá, bỏ ${r.removals} giá riêng.` });
        onDone();
      }
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đọc được file.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/30 p-4" role="dialog" aria-modal="true" aria-label="Nhập file bảng giá">
      <div className="mt-10 w-full max-w-2xl rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3">
          <h2 className="font-semibold">Nhập file bảng giá</h2>
          <button className="p-1" aria-label="Đóng" onClick={onClose}><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-3 p-5 text-sm">
          <p className="text-[var(--text-secondary)]">
            Dùng file Excel xuất từ màn này làm mẫu. Cần các cột {listId ? "" : "Mã bảng giá, "}SKU và Giá bảng giá. Ô giá để trống sẽ bỏ giá riêng của phiên bản đó.
          </p>
          <label className={`${btnGhost} cursor-pointer`}>
            <Upload className="h-4 w-4" /> {file ? file.name : "Chọn file .xlsx"}
            <input type="file" accept=".xlsx" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setMsg(null); }} />
          </label>
          <Notice msg={msg} />
          {preview && (
            <>
              <p>
                {preview.total} dòng: <b>{preview.updates}</b> đặt giá, <b>{preview.removals}</b> bỏ giá riêng,{" "}
                <b className={preview.errors ? "text-red-600" : ""}>{preview.errors}</b> lỗi.
              </p>
              <div className="max-h-72 overflow-auto rounded border border-[var(--border-subtle)]">
                <table className="w-full text-xs">
                  <thead><tr><th className={thCls}>Dòng</th><th className={thCls}>Bảng giá</th><th className={thCls}>SKU</th><th className={thCls}>Giá</th><th className={thCls}>Kết quả</th></tr></thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.row} className={r.action === "ERROR" ? "bg-red-50" : ""}>
                        <td className={tdCls}>{r.row}</td><td className={tdCls}>{r.listCode}</td><td className={tdCls}>{r.sku}</td>
                        <td className={tdCls}>{r.priceVnd != null ? formatVnd(r.priceVnd) : "—"}</td><td className={tdCls}>{r.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
          <button className={btnGhost} onClick={onClose}>Đóng</button>
          {!preview?.applied && (
            preview && preview.errors === 0 ? (
              <button className={btnPrimary} disabled={busy} onClick={() => void run(true)}>Áp dụng {preview.updates + preview.removals} thay đổi</button>
            ) : (
              <button className={btnPrimary} disabled={!file || busy} onClick={() => void run(false)}>{busy ? "Đang đọc…" : "Kiểm tra file"}</button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
