// Lucian UX/UI Prompt #165 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#165
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, loadOrderPoints, shortVnd, vnDay, type OrderPoint } from "@/lib/order-stats";
import "./ux-base.css";
import "./u165.css";

const Z: Record<80 | 95, number> = { 80: 1.2816, 95: 1.96 };
// Vùng vẽ trong viewBox 300×200 (giữ đúng toạ độ của bản gốc).
const X0 = 6;
const X_TODAY = 153;
const X_END = 294;
const Y_BASE = 160;
const Y_TOP = 22;

type Level = 80 | 95;
type Period = "week" | "month" | "year";
type Metric = "money" | "count";

/** Mỗi kỳ là một khối ngày liền nhau, khối cuối kết thúc hôm nay (giờ VN), nên không có kỳ dở dang. */
const PERIODS: Record<Period, { label: string; days: number; past: number; ahead: number; unit: string; last: string }> = {
  week: { label: "Tuần", days: 7, past: 12, ahead: 4, unit: "tuần", last: "7 ngày gần nhất" },
  month: { label: "Tháng", days: 30, past: 12, ahead: 3, unit: "tháng", last: "30 ngày gần nhất" },
  year: { label: "Năm", days: 365, past: 4, ahead: 1, unit: "năm", last: "365 ngày gần nhất" },
};
const MAX_DAYS = Math.max(...Object.values(PERIODS).map((p) => p.days * p.past));

interface Bucket { orders: number; money: number }
interface Model { buckets: Bucket[]; series: number[]; yhat: number[]; se: number[] }

function buildModel(points: OrderPoint[], today: string, period: Period, metric: Metric): Model {
  const { days, past, ahead } = PERIODS[period];
  const start = addDays(today, -(days * past - 1));
  const buckets: Bucket[] = Array.from({ length: past }, () => ({ orders: 0, money: 0 }));
  for (const p of points) {
    const idx = Math.floor((Date.parse(p.day) - Date.parse(start)) / 86_400_000 / days);
    if (idx >= 0 && idx < past) { buckets[idx].orders++; buckets[idx].money += p.totalVnd; }
  }
  const series = buckets.map((b) => (metric === "money" ? b.money : b.orders));
  // Hồi quy tuyến tính + khoảng dự đoán.
  const n = past;
  const xm = (n - 1) / 2;
  const ym = series.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  series.forEach((v, i) => { sxx += (i - xm) ** 2; sxy += (i - xm) * (v - ym); });
  const b = sxy / sxx;
  const a = ym - b * xm;
  const sse = series.reduce((s, v, i) => s + (v - (a + b * i)) ** 2, 0);
  const s = Math.sqrt(sse / Math.max(1, n - 2));
  const yhat: number[] = [];
  const se: number[] = [];
  for (let k = 1; k <= ahead; k++) {
    const x = n - 1 + k;
    yhat.push(Math.max(0, a + b * x));
    se.push(s * Math.sqrt(1 + 1 / n + (x - xm) ** 2 / sxx));
  }
  return { buckets, series, yhat, se };
}

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function ForecastBand() {
  const [points, setPoints] = useState<OrderPoint[] | null>(null);
  const [today] = useState(() => vnDay(new Date()));
  const [err, setErr] = useState<string | null>(null);
  const [k, setK] = useState<Level>(80);
  const [period, setPeriod] = useState<Period>("week");
  const [metric, setMetric] = useState<Metric>("money");
  const bandRef = useRef<SVGPolygonElement>(null);
  const current = useRef<number[][] | null>(null);
  const af = useRef(0);

  useEffect(() => {
    let alive = true;
    loadOrderPoints(addDays(today, -(MAX_DAYS - 1)), today, 100)
      .then(({ points: p }) => { if (alive) setPoints(p); })
      .catch(() => { if (alive) setErr("Không tải được dữ liệu đơn hàng."); });
    return () => { alive = false; };
  }, [today]);

  const model = useMemo(() => (points ? buildModel(points, today, period, metric) : null), [points, today, period, metric]);
  const fmt = (v: number) => (metric === "money" ? shortVnd(v) : `${Math.round(v)} đơn`);

  // Thang đo cố định theo dải 95% để khi đổi 80% ↔ 95% chỉ có dải thay đổi.
  const geo = useMemo(() => {
    if (!model) return null;
    const { past, ahead } = PERIODS[period];
    const top = Math.max(1, ...model.series, ...model.yhat.map((v, i) => v + Z[95] * model.se[i]));
    const y = (v: number) => Y_BASE - (Math.max(0, v) / top) * (Y_BASE - Y_TOP);
    const xp = (i: number) => X0 + (i * (X_TODAY - X0)) / (past - 1);
    const xf = (i: number) => X_TODAY + (i * (X_END - X_TODAY)) / ahead;
    const last = model.series[past - 1];
    const line = (vals: number[], x: (i: number) => number) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
    const band = (lvl: Level) => {
      const mid = [last, ...model.yhat];
      const half = [0, ...model.se.map((s) => Z[lvl] * s)];
      const upper = mid.map((v, i) => [xf(i), y(v + half[i])]);
      const lower = mid.map((v, i) => [xf(i), y(v - half[i])]).reverse();
      return upper.concat(lower);
    };
    return { past: line(model.series, xp), future: line([last, ...model.yhat], xf), band, empty: model.series.every((v) => v === 0) };
  }, [model, period]);

  // Hoạt ảnh dải: 500 ms, easeOutCubic, bỏ qua khi bật giảm chuyển động (như bản gốc).
  useEffect(() => {
    const el = bandRef.current;
    if (!geo || !el) return;
    const target = geo.band(k);
    const old = current.current && current.current.length === target.length ? current.current : target;
    cancelAnimationFrame(af.current);
    const start = performance.now();
    const duration = reduced() ? 0 : 500;
    const tick = (now: number) => {
      let t = duration ? Math.min(1, (now - start) / duration) : 1;
      t = 1 - Math.pow(1 - t, 3);
      const pts = target.map((p, i) => p.map((v, j) => old[i][j] + (v - old[i][j]) * t));
      current.current = pts;
      el.setAttribute("points", pts.map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" "));
      if (t < 1) af.current = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(af.current);
  }, [geo, k]);

  if (err) return <div className="ux u165"><p className="empty" role="alert">{err}</p></div>;
  if (!points || !model || !geo) return <div className="ux u165"><p className="empty">Đang tải…</p></div>;

  const P = PERIODS[period];
  const lastHat = model.yhat[P.ahead - 1];
  const lastHalf = Z[k] * model.se[P.ahead - 1];
  const lo = Math.max(0, lastHat - lastHalf);
  const hi = lastHat + lastHalf;
  const recent = model.buckets[P.past - 1];
  const todayOrders = points.filter((p) => p.day === today);
  const todayMoney = todayOrders.reduce((s, p) => s + p.totalVnd, 0);

  return (
    <div className="ux u165" data-state={k}>
      <div className="controls" role="group" aria-label="Tính theo">
        {(Object.keys(PERIODS) as Period[]).map((v) => (
          <button key={v} type="button" aria-pressed={period === v} onClick={() => setPeriod(v)}>{PERIODS[v].label}</button>
        ))}
      </div>
      <div className="controls" role="group" aria-label="Chỉ số">
        <button type="button" aria-pressed={metric === "money"} onClick={() => setMetric("money")}>Số tiền</button>
        <button type="button" aria-pressed={metric === "count"} onClick={() => setMetric("count")}>Số đơn</button>
      </div>
      {geo.empty ? (
        <p className="empty">Chưa có đơn nào trong {P.past} {P.unit} qua để dự báo.</p>
      ) : (
        <>
          <svg className="forecast" viewBox="0 0 300 200" aria-hidden="true">
            <path className="gridline" d={`M0 ${Y_BASE}H300`} />
            <path className="past" d={geo.past} />
            <polygon className="band" ref={bandRef} />
            <path className="future" d={geo.future} />
            <line x1={X_TODAY} x2={X_TODAY} y1="18" y2="169" className="gridline" />
            <text x={X_TODAY - 46} y="188">Hôm nay</text>
            <text x="236" y="188">+{P.ahead} {P.unit}</text>
            <text x="5" y="188">{P.past} {P.unit} qua</text>
          </svg>
          <div className="controls" role="group" aria-label="Mức tin cậy của dự báo">
            {([80, 95] as const).map((v) => (
              <button key={v} type="button" aria-pressed={k === v} onClick={() => setK(v)}>Khoảng {v}%</button>
            ))}
          </div>
        </>
      )}
      <div className="status" aria-live="polite">
        {!geo.empty && <>{P.ahead > 1 ? `${P.label} thứ ${P.ahead} tới` : `${P.label} tới`}: dự báo {fmt(lastHat)} · khoảng {k}%: <b>{fmt(lo)}–{fmt(hi)}</b><br /></>}
        <small>{P.last}: <b>{recent.orders} đơn · {shortVnd(recent.money)}</b> · Hôm nay: <b>{todayOrders.length} đơn · {shortVnd(todayMoney)}</b></small>
      </div>
    </div>
  );
}
