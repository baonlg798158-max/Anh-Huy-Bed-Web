// Lucian UX/UI Prompt #164 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#164
"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { addDays, loadOrderPoints, shortVnd, vnDay, type OrderPoint } from "@/lib/order-stats";
import "./ux-base.css";
import "./u164.css";

const BIN_CHOICES = [4, 8, 12] as const;
type Bins = (typeof BIN_CHOICES)[number];
type Period = "week" | "month" | "year";
type Metric = "count" | "money";

/** Khoảng ngày kết thúc hôm nay (giờ VN). */
const PERIODS: Record<Period, { label: string; days: number; text: string }> = {
  week: { label: "Tuần", days: 7, text: "7 ngày qua" },
  month: { label: "Tháng", days: 30, text: "30 ngày qua" },
  year: { label: "Năm", days: 365, text: "365 ngày qua" },
};

/** Làm tròn lên thành số "đẹp" để mốc nhóm dễ đọc (vd 7,3tr → 8tr). */
function niceCeil(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = [1, 1.2, 1.5, 2, 2.4, 3, 4, 5, 6, 8, 10].find((s) => s * p >= v) ?? 10;
  return m * p;
}

/** Phân bố giá trị đơn (không tính đơn nháp, đơn hủy) theo tuần / tháng / năm gần nhất. */
export default function OrderValueHistogram() {
  const [today] = useState(() => vnDay(new Date()));
  const [all, setAll] = useState<OrderPoint[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [n, setN] = useState<Bins>(4);
  const [period, setPeriod] = useState<Period>("month");
  const [metric, setMetric] = useState<Metric>("count");

  useEffect(() => {
    let alive = true;
    loadOrderPoints(addDays(today, -(PERIODS.year.days - 1)), today)
      .then(({ points, truncated: t }) => { if (!alive) return; setAll(points); setTruncated(t); })
      .catch(() => { if (alive) setErr("Không tải được dữ liệu đơn hàng."); });
    return () => { alive = false; };
  }, [today]);

  const values = useMemo(() => {
    if (!all) return null;
    const from = addDays(today, -(PERIODS[period].days - 1));
    return all.filter((p) => p.day >= from).map((p) => p.totalVnd);
  }, [all, today, period]);

  const upper = useMemo(() => niceCeil(Math.max(0, ...(values ?? [0]))), [values]);
  const bins = useMemo(() => {
    const b = Array<number>(n).fill(0);
    (values ?? []).forEach((v) => { b[Math.max(0, Math.min(n - 1, Math.floor((v / upper) * n)))] += metric === "count" ? 1 : v; });
    return b;
  }, [values, n, upper, metric]);

  if (err) return <div className="ux u164"><p className="empty" role="alert">{err}</p></div>;
  if (!values) return <div className="ux u164"><p className="empty">Đang tải…</p></div>;

  const P = PERIODS[period];
  const total = values.reduce((s, v) => s + v, 0);
  const max = Math.max(1, ...bins);
  const top = bins.indexOf(Math.max(...bins));
  const edge = (i: number) => shortVnd((i * upper) / n);
  const range = (i: number) => `${edge(i)}–${edge(i + 1)}`;
  const fmt = (v: number) => (metric === "count" ? String(v) : shortVnd(v));
  const unit = (v: number) => (metric === "count" ? `${v} đơn` : shortVnd(v));

  return (
    <div className="ux u164" data-state={n}>
      <div className="controls" role="group" aria-label="Tính theo">
        {(Object.keys(PERIODS) as Period[]).map((v) => (
          <button key={v} type="button" aria-pressed={period === v} onClick={() => setPeriod(v)}>{PERIODS[v].label}</button>
        ))}
      </div>
      <div className="controls" role="group" aria-label="Chỉ số">
        <button type="button" aria-pressed={metric === "count"} onClick={() => setMetric("count")}>Số đơn</button>
        <button type="button" aria-pressed={metric === "money"} onClick={() => setMetric("money")}>Số tiền</button>
      </div>
      {values.length === 0 ? (
        <p className="empty">Chưa có đơn trong {P.text}.</p>
      ) : (
        <>
          <div className="hist" role="img" aria-label={`Phân bố giá trị đơn ${P.text}: ${bins.map((v, i) => `${range(i)}: ${unit(v)}`).join("; ")}`}>
            {bins.map((v, i) => (
              <div className="bin" key={`${period}-${metric}-${n}-${i}`} title={`${range(i)}, ${unit(v)}`}>
                <div className="bar" style={{ "--height": `${(v / max) * 130}px` } as CSSProperties}>
                  <b>{fmt(v)}</b>
                </div>
              </div>
            ))}
          </div>
          <div className="axis"><small>0đ</small><small>{shortVnd(upper)}</small></div>
          <div className="controls" role="group" aria-label="Số nhóm của biểu đồ">
            {BIN_CHOICES.map((v) => (
              <button key={v} type="button" aria-pressed={n === v} onClick={() => setN(v)}>{v} nhóm</button>
            ))}
          </div>
        </>
      )}
      <div className="status" aria-live="polite">
        {values.length > 0 && <>{metric === "count" ? "Phổ biến nhất" : "Mang về nhiều tiền nhất"} <b>{range(top)}</b> · {unit(bins[top])}<br /></>}
        <small>{P.text}: <b>{values.length} đơn · {shortVnd(total)}</b></small>
        {truncated && <><br /><small>Chỉ tính 5.000 đơn đầu tiên trong khoảng này.</small></>}
      </div>
    </div>
  );
}
