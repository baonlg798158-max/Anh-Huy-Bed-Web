"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Card, Field, Notice, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDate, formatVnd } from "@/lib/format";
import { dashboardApi, type CustomerProfile } from "@/lib/dashboard-api";

/** Sapo-style customer summary: totals, debt with the orders still owing, tags and invoice details. */
export default function CustomerProfileCard({ customerId }: { customerId: number }) {
  const [p, setP] = useState<CustomerProfile | null>(null);
  const [tags, setTags] = useState("");
  const [company, setCompany] = useState("");
  const [taxCode, setTaxCode] = useState("");
  const [invAddr, setInvAddr] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  function fill(x: CustomerProfile) {
    setP(x);
    setTags((x.tags ?? "").split(",").filter(Boolean).join(", "));
    setCompany(x.invoiceCompany ?? "");
    setTaxCode(x.invoiceTaxCode ?? "");
    setInvAddr(x.invoiceAddress ?? "");
  }

  useEffect(() => {
    dashboardApi.profile(customerId).then(fill).catch((e) => setMsg({ ok: false, text: errText(e, "Không tải được hồ sơ.") }));
  }, [customerId]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      fill(await dashboardApi.updateProfile(customerId, { tags, invoiceCompany: company, invoiceTaxCode: taxCode, invoiceAddress: invAddr }));
      setMsg({ ok: true, text: "Đã lưu hồ sơ khách." });
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "Không lưu được.") });
    } finally {
      setSaving(false);
    }
  }

  if (!p) return <Notice msg={msg} />;
  const stats = [
    { label: "Đã mua", value: formatVnd(p.totalSpentVnd), sub: `${p.orderCount} đơn hoàn thành` },
    { label: "Trung bình / đơn", value: formatVnd(p.avgOrderVnd) },
    { label: "Còn nợ", value: formatVnd(p.debtVnd), warn: p.debtVnd > 0 },
    { label: "Mua lần đầu", value: p.firstOrderAt ? formatDate(p.firstOrderAt) : "—", sub: p.lastOrderAt ? `Gần nhất ${formatDate(p.lastOrderAt)}` : undefined },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-white p-4 ring-1 ring-[var(--border-subtle)]">
            <div className="text-sm text-[var(--text-secondary)]">{s.label}</div>
            <div className={`mt-1 text-xl font-semibold tabular-nums ${s.warn ? "text-red-700" : ""}`}>{s.value}</div>
            {s.sub && <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{s.sub}</div>}
          </div>
        ))}
      </div>
      {p.debtOrders.length > 0 && (
        <Card title="Đơn còn nợ">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={thCls}>Mã đơn</th><th className={`${thCls} text-right`}>Tổng</th><th className={`${thCls} text-right`}>Đã trả</th><th className={`${thCls} text-right`}>Còn nợ</th><th className={thCls}>Ngày đặt</th></tr></thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {p.debtOrders.map((o) => (
                  <tr key={o.orderId}>
                    <td className={tdCls}><Link href={`/orders/${o.orderId}`} className="text-[var(--brand-primary)] hover:underline">{o.orderCode}</Link></td>
                    <td className={`${tdCls} text-right tabular-nums`}>{formatVnd(o.totalVnd)}</td>
                    <td className={`${tdCls} text-right tabular-nums`}>{formatVnd(o.paidVnd)}</td>
                    <td className={`${tdCls} text-right font-semibold tabular-nums text-red-700`}>{formatVnd(o.remainingVnd)}</td>
                    <td className={tdCls}>{formatDate(o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">Mở đơn và bấm “Nhận tiền” để thu nợ.</p>
        </Card>
      )}
      <Card title="Thẻ và thông tin xuất hóa đơn">
        <form onSubmit={save} className="grid gap-3 md:grid-cols-2">
          <Field label="Thẻ (cách nhau bằng dấu phẩy)" hint="Ví dụ: VIP, khách sỉ, hay đổi trả">
            <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} maxLength={400} />
          </Field>
          <Field label="Tên công ty">
            <input className={inputCls} value={company} onChange={(e) => setCompany(e.target.value)} maxLength={200} />
          </Field>
          <Field label="Mã số thuế">
            <input className={inputCls} value={taxCode} onChange={(e) => setTaxCode(e.target.value)} inputMode="numeric" maxLength={14} />
          </Field>
          <Field label="Địa chỉ xuất hóa đơn">
            <input className={inputCls} value={invAddr} onChange={(e) => setInvAddr(e.target.value)} maxLength={300} />
          </Field>
          <div className="flex items-center gap-3 md:col-span-2">
            <button type="submit" className={btnPrimary} disabled={saving}>{saving ? "Đang lưu..." : "Lưu"}</button>
            <Notice msg={msg} />
          </div>
        </form>
      </Card>
    </div>
  );
}
