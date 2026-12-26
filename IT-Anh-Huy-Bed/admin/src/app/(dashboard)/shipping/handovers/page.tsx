"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import ShippingTabs from "@/components/shipping/ShippingTabs";
import { Loading, Notice, PageHeader, errText, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { shippingApi, type Handover } from "@/lib/shipping-api";

export default function HandoversPage() {
  const [rows, setRows] = useState<Handover[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { shippingApi.handovers().then(setRows).catch((e) => { setErr(errText(e, "Không tải được.")); setRows([]); }); }, []);
  return (
    <main className="space-y-4">
      <PageHeader title="Biên bản bàn giao" subtitle="Mỗi lần giao kiện cho shipper tạo một biên bản để hai bên ký." />
      <ShippingTabs />
      <Notice msg={err ? { ok: false, text: err } : null} />
      <div className="overflow-x-auto rounded-lg bg-white ring-1 ring-[var(--border-subtle)]">
        {rows === null ? <div className="p-6"><Loading /></div> : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-[var(--text-secondary)]">Chưa có lần bàn giao nào. Bàn giao ở trang Đóng gói, bước 3.</p>
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50"><tr><th className={thCls}>Mã</th><th className={thCls}>Đơn vị vận chuyển</th><th className={`${thCls} text-right`}>Số kiện</th><th className={`${thCls} text-right`}>Tổng COD</th><th className={thCls}>Người tạo</th><th className={thCls}>Thời gian</th><th className={thCls}></th></tr></thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((h) => (
                <tr key={h.id}>
                  <td className={`${tdCls} font-mono text-xs font-semibold`}>{h.code}</td>
                  <td className={tdCls}>{h.carrierName}{h.note && <div className="text-xs text-[var(--text-secondary)]">{h.note}</div>}</td>
                  <td className={`${tdCls} text-right tabular-nums`}>{h.parcels}</td>
                  <td className={`${tdCls} whitespace-nowrap text-right tabular-nums`}>{formatVnd(h.codVnd)}</td>
                  <td className={tdCls}>{h.createdByName ?? "—"}</td>
                  <td className={`${tdCls} whitespace-nowrap text-xs`}>{formatDateTime(h.createdAt)}</td>
                  <td className={`${tdCls} text-right`}><Link href={`/print/handover/${h.id}`} target="_blank" className="inline-flex items-center gap-1 text-sm text-[var(--brand-primary)] hover:underline"><Printer className="h-3.5 w-3.5" aria-hidden="true" /> In</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
