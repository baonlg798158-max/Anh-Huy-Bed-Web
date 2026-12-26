"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/lib/format";
import { opsApi, type Lot } from "@/lib/ops-api";
import { Card, tdCls, thCls } from "@/components/ui/kit";

/** Stock by lot / expiry. "Sắp hết hạn" = expiring within 60 days (backend decides). */
export default function LotsPanel() {
  const [lots, setLots] = useState<Lot[]>([]);
  const [expiringOnly, setExpiringOnly] = useState(false);

  useEffect(() => {
    opsApi.lots(expiringOnly).then(setLots).catch(() => setLots([]));
  }, [expiringOnly]);

  const today = new Date().toISOString().slice(0, 10);
  return (
    <Card
      title={`Tồn theo lô / hạn dùng (${lots.length})`}
      actions={
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={expiringOnly} onChange={(e) => setExpiringOnly(e.target.checked)} /> Chỉ lô sắp hết hạn
        </label>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px]">
          <thead className="border-b border-[var(--border-subtle)]">
            <tr><th className={thCls}>Sản phẩm</th><th className={thCls}>Số lô</th><th className={thCls}>Hạn dùng</th><th className={`${thCls} text-right`}>Còn</th></tr>
          </thead>
          <tbody>
            {lots.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">Chưa có lô nào. Nhập kho kèm số lô để theo dõi.</td></tr>}
            {lots.map((l) => (
              <tr key={l.id} className="border-b border-[var(--border-subtle)] last:border-0">
                <td className={tdCls}><div className="font-medium">{l.productName}</div><div className="font-mono text-xs text-[var(--text-secondary)]">{l.sku}</div></td>
                <td className={`${tdCls} font-mono`}>{l.lotCode}</td>
                <td className={`${tdCls} ${l.expiresOn && l.expiresOn < today ? "font-medium text-[var(--status-danger)]" : ""}`}>{l.expiresOn ? formatDate(l.expiresOn) : "Không hạn"}</td>
                <td className={`${tdCls} text-right`}>{l.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
