"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import RangePicker from "@/components/finance/RangePicker";
import RevenueBars from "@/components/finance/RevenueBars";
import ForecastBand from "@/components/ux/ForecastBand";
import OrderValueHistogram from "@/components/ux/OrderValueHistogram";
import { Card, Loading, Notice, PageHeader, btnGhost, errText, tdCls, thCls } from "@/components/ui/kit";
import { formatVnd } from "@/lib/format";
import { RANGE_PRESETS, downloadCsv, financeApi, type Report } from "@/lib/finance-api";
import { CHANNEL_LABELS, type Channel } from "@/lib/ops-api";

export default function ReportsPage() {
  const [[from, to], setRange] = useState<[string, string]>(() => RANGE_PRESETS[2].range());
  const [r, setR] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);

  const load = useCallback(async () => {
    setR(null);
    try {
      setR(await financeApi.report(from, to));
      setErr(null);
    } catch (e) {
      setErr(errText(e, "Không tải được báo cáo."));
    }
  }, [from, to]);

  useEffect(() => { void load(); }, [load]);

  const o = r?.overview;
  const margin = o && o.netRevenueVnd > 0 ? Math.round((o.grossProfitVnd / o.netRevenueVnd) * 1000) / 10 : 0;

  function exportAll() {
    if (!r) return;
    downloadCsv(`bao-cao_${from}_${to}.csv`, ["Ngày", "Số đơn", "Doanh thu", "Lãi gộp"],
      r.byDay.map((d) => [d.day, d.orders, d.revenueVnd, d.profitVnd]));
  }
  function exportProducts() {
    if (!r) return;
    downloadCsv(`hang-ban-chay_${from}_${to}.csv`, ["SKU", "Sản phẩm", "Số lượng", "Doanh thu", "Giá vốn", "Lãi gộp"],
      r.topProducts.map((p) => [p.sku, p.name, p.quantity, p.revenueVnd, p.costVnd, p.profitVnd]));
  }

  return (
    <main className="space-y-5">
      <PageHeader title="Báo cáo" subtitle="Doanh thu tính khi đơn hoàn thành, trừ tiền hoàn trả và phí ship. Lãi gộp = doanh thu − giá vốn. Giá đã gồm VAT." />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <RangePicker from={from} to={to} onChange={(f, t) => setRange([f, t])} />
        <button type="button" className={`${btnGhost} whitespace-nowrap`} onClick={exportAll} disabled={!r}><Download className="h-4 w-4" aria-hidden="true" /> Xuất Excel</button>
      </div>
      <Notice msg={err ? { ok: false, text: err } : null} />
      {!r || !o ? (!err && <Loading />) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Doanh thu thuần" value={formatVnd(o.netRevenueVnd)} sub={o.refundsVnd > 0 ? `Đã trừ hoàn ${formatVnd(o.refundsVnd)}` : `${o.ordersCompleted} đơn hoàn thành`} />
            <Tile label="Lãi gộp" value={formatVnd(o.grossProfitVnd)} sub={`Biên lãi ${margin}%`} />
            <Tile label="Đơn đặt mới" value={String(o.ordersPlaced)} sub={`${o.ordersCancelled} đơn hủy · TB ${formatVnd(o.avgOrderVnd)}/đơn`} />
            <Tile label="Giá trị tồn kho" value={formatVnd(o.stockValueVnd)} sub={`${o.newCustomers} khách mới`} />
          </div>
          <Card title="Doanh thu theo ngày" actions={<button type="button" className="text-sm text-[var(--brand-primary)] hover:underline" onClick={() => setShowTable(!showTable)}>{showTable ? "Xem biểu đồ" : "Xem dạng bảng"}</button>}>
            {showTable ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-[var(--border-subtle)]"><tr><th className={thCls}>Ngày</th><th className={`${thCls} text-right`}>Số đơn</th><th className={`${thCls} text-right`}>Doanh thu</th><th className={`${thCls} text-right`}>Lãi gộp</th></tr></thead>
                  <tbody>
                    {r.byDay.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">Chưa có đơn hoàn thành.</td></tr>}
                    {r.byDay.map((d) => <tr key={d.day} className="border-b border-[var(--border-subtle)] last:border-0"><td className={tdCls}>{d.day.split("-").reverse().join("/")}</td><td className={`${tdCls} text-right`}>{d.orders}</td><td className={`${tdCls} text-right`}>{formatVnd(d.revenueVnd)}</td><td className={`${tdCls} text-right`}>{formatVnd(d.profitVnd)}</td></tr>)}
                  </tbody>
                </table>
              </div>
            ) : <RevenueBars rows={r.byDay} from={r.from} to={r.to} />}
          </Card>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Số đơn và số tiền theo tuần, tháng, năm">
              <p className="-mt-2 mb-1 text-xs text-[var(--text-secondary)]">Tổng số đơn hoặc số tiền từ đơn đặt mỗi tuần (7 ngày), tháng (30 ngày) hoặc năm (365 ngày) tính đến hôm nay, kèm dự báo theo xu hướng. Không tính đơn nháp, đơn hủy.</p>
              <ForecastBand />
            </Card>
            <Card title="Phân bố giá trị đơn">
              <p className="-mt-2 mb-1 text-xs text-[var(--text-secondary)]">Số đơn hoặc số tiền theo từng mức giá trị đơn, trong tuần (7 ngày), tháng (30 ngày) hoặc năm (365 ngày) gần nhất. Không tính đơn nháp, đơn hủy.</p>
              <OrderValueHistogram />
            </Card>
          </div>
          <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
            <Card title="Theo nguồn đơn">
              <table className="w-full">
                <thead className="border-b border-[var(--border-subtle)]"><tr><th className={thCls}>Nguồn</th><th className={`${thCls} text-right`}>Đơn</th><th className={`${thCls} text-right`}>Doanh thu</th></tr></thead>
                <tbody>
                  {r.byChannel.length === 0 && <tr><td colSpan={3} className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">Chưa có dữ liệu.</td></tr>}
                  {r.byChannel.map((c) => {
                    const total = r.byChannel.reduce((s, x) => s + x.revenueVnd, 0) || 1;
                    return (
                      <tr key={c.channel} className="border-b border-[var(--border-subtle)] last:border-0">
                        <td className={tdCls}>
                          {CHANNEL_LABELS[c.channel as Channel] ?? c.channel}
                          <div className="mt-1 h-1.5 rounded bg-[var(--bg-page)]" aria-hidden="true"><div className="h-1.5 rounded bg-[var(--brand-primary)]" style={{ width: `${(c.revenueVnd / total) * 100}%` }} /></div>
                        </td>
                        <td className={`${tdCls} text-right`}>{c.orders}</td>
                        <td className={`${tdCls} text-right`}>{formatVnd(c.revenueVnd)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
            <Card title="Hàng bán chạy" actions={<button type="button" className="text-sm text-[var(--brand-primary)] hover:underline" onClick={exportProducts}>Xuất Excel</button>}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px]">
                  <thead className="border-b border-[var(--border-subtle)]"><tr><th className={thCls}>Sản phẩm</th><th className={`${thCls} text-right`}>SL</th><th className={`${thCls} text-right`}>Doanh thu</th><th className={`${thCls} text-right`}>Lãi gộp</th></tr></thead>
                  <tbody>
                    {r.topProducts.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">Chưa có dữ liệu.</td></tr>}
                    {r.topProducts.map((p) => (
                      <tr key={`${p.variantId}-${p.sku}`} className="border-b border-[var(--border-subtle)] last:border-0">
                        <td className={tdCls}><div className="font-medium">{p.name}</div><div className="text-xs text-[var(--text-secondary)]">{p.sku}</div></td>
                        <td className={`${tdCls} text-right`}>{p.quantity}</td>
                        <td className={`${tdCls} text-right`}>{formatVnd(p.revenueVnd)}</td>
                        <td className={`${tdCls} text-right`}>{formatVnd(p.profitVnd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </main>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <h2 className="text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">{label}</h2>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">{sub}</p>
    </section>
  );
}
