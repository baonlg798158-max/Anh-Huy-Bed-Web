// Lucian UX/UI Prompt #151 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#151
"use client";

import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { adminApi, AdminApiError } from "@/lib/admin-api";
import "./ux-base.css";
import "./u151.css";

const WEEKS = 12;
const CELLS = WEEKS * 7; // 84 ngày, xếp theo tuần (cột) và thứ (hàng, Thứ Hai trên cùng)
const TZ = "Asia/Ho_Chi_Minh";
const WDF = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const MAX_PAGES = 50; // 50 × 100 đơn; đủ cho 3 tháng của cửa hàng

const vnKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
/** Ngày lịch (UTC 00:00) từ "yyyy-mm-dd" để cộng trừ ngày không lệch múi giờ. */
const fromKey = (k: string) => new Date(`${k}T00:00:00Z`);
const toKey = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const pad = (n: number) => String(n).padStart(2, "0");
/** 00:00 giờ Việt Nam của ngày k, dạng ISO để gửi lên API. */
const vnStartIso = (k: string) => new Date(`${k}T00:00:00+07:00`).toISOString();

interface Cell { key: string; date: Date; future: boolean }

function buildCells(todayKey: string): Cell[] {
  const today = fromKey(todayKey);
  const mondayOffset = (today.getUTCDay() + 6) % 7;
  const start = addDays(today, -mondayOffset - (WEEKS - 1) * 7);
  return Array.from({ length: CELLS }, (_, i) => {
    const date = addDays(start, i);
    const key = toKey(date);
    return { key, date, future: key > todayKey };
  });
}

/** Ô nhiệt độ lượng đơn: mỗi ô là một ngày trong 12 tuần gần nhất, kéo thanh trượt để xem số đơn ngày và tổng đơn tháng. */
export function OrderHeatmap() {
  const [todayKey] = useState(() => vnKey(new Date()));
  const cells = useMemo(() => buildCells(todayKey), [todayKey]);
  const lastIdx = cells.findIndex((c) => c.key === todayKey);
  const [idx, setIdx] = useState(lastIdx);
  const [counts, setCounts] = useState<Map<string, number> | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error" | "forbidden">("loading");
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    let alive = true;
    // Tải từ ngày 1 của tháng đầu tiên để tổng tháng đầu cũng đầy đủ.
    const first = cells[0].date;
    const fromK = `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-01`;
    (async () => {
      const map = new Map<string, number>();
      let page = 0;
      let more = true;
      while (more && page < MAX_PAGES) {
        const res = await adminApi.listOrders({ fromDate: vnStartIso(fromK), toDate: new Date().toISOString(), page, size: 100 });
        for (const o of res.items) {
          // Cùng cách đếm "Đơn đặt mới" của trang Tổng quan: bỏ đơn nháp và đơn đã hủy.
          if (o.orderStatus === "DRAFT" || o.orderStatus === "CANCELLED") continue;
          const k = vnKey(new Date(o.createdAt));
          map.set(k, (map.get(k) ?? 0) + 1);
        }
        page += 1;
        more = page < res.totalPages;
      }
      if (!alive) return;
      setTruncated(more);
      setCounts(map);
      setState("ok");
    })().catch((e) => {
      if (!alive) return;
      setState(e instanceof AdminApiError && e.status === 403 ? "forbidden" : "error");
    });
    return () => { alive = false; };
  }, [cells]);

  const max = useMemo(() => {
    let m = 0;
    if (counts) for (const c of cells) m = Math.max(m, counts.get(c.key) ?? 0);
    return m;
  }, [counts, cells]);

  const level = (n: number) => (n <= 0 || max === 0 ? 0 : Math.max(1, Math.ceil((n / max) * 5)));

  // Nhãn tháng ở cột tuần chứa ngày 1 của tháng (tháng đầu ở cột 1).
  const months = useMemo(() => {
    const out: { col: number; label: string }[] = [];
    let last = -1;
    cells.forEach((c, i) => {
      const m = c.date.getUTCMonth();
      if (m !== last && (i === 0 || c.date.getUTCDate() === 1)) {
        const col = Math.floor(i / 7) + 1;
        if (out.length && out[out.length - 1].col === col) out.pop();
        out.push({ col, label: `Th${m + 1}` });
        last = m;
      }
    });
    return out;
  }, [cells]);

  if (state === "forbidden") return null;

  const cur = cells[idx];
  const n = counts?.get(cur.key) ?? 0;
  const mKey = cur.key.slice(0, 7);
  let monthTotal = 0;
  counts?.forEach((v, k) => { if (k.startsWith(mKey)) monthTotal += v; });
  const mLabel = `tháng ${cur.date.getUTCMonth() + 1}/${cur.date.getUTCFullYear()}`;
  const dLabel = `${WDF[cur.date.getUTCDay()]}, ${pad(cur.date.getUTCDate())}/${pad(cur.date.getUTCMonth() + 1)}/${cur.date.getUTCFullYear()}`;
  const ready = state === "ok";

  function pick(e: PointerEvent<HTMLDivElement>) {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
    if (t && t.dataset.i && !t.classList.contains("future")) setIdx(+t.dataset.i);
  }

  return (
    <div className="ux u151" data-state={String(idx)}>
      <div className="month" aria-hidden="true">
        {months.map((m) => <span key={m.col} style={{ gridColumn: m.col }}>{m.label}</span>)}
      </div>
      <div className="heat" aria-hidden="true" onPointerDown={pick}>
        {cells.map((c, i) => (
          <i
            key={c.key}
            data-i={i}
            title={c.future ? undefined : `${pad(c.date.getUTCDate())}/${pad(c.date.getUTCMonth() + 1)}: ${counts?.get(c.key) ?? 0} đơn`}
            className={`${c.future ? "future" : ""}${i === idx ? " chosen" : ""}`}
            style={{ "--v": level(counts?.get(c.key) ?? 0) } as CSSProperties}
          />
        ))}
      </div>
      <input
        className="range"
        type="range"
        min={0}
        max={lastIdx}
        step={1}
        value={idx}
        onChange={(e) => setIdx(+e.target.value)}
        aria-label="Ngày xem lượng đơn"
        aria-valuetext={ready ? `${dLabel}, ${n} đơn; ${mLabel} ${monthTotal} đơn` : dLabel}
      />
      <div className="inline">
        <time className="date" dateTime={cur.key}>{dLabel}</time>
        <output className="count" aria-live="polite">{ready ? `${n} đơn` : state === "error" ? "—" : "…"}</output>
      </div>
      <div className="status">
        {state === "error" ? "Không tải được số đơn. Tải lại trang để thử lại." : (
          <>Tổng {mLabel}: <b>{ready ? `${monthTotal.toLocaleString("vi-VN")} đơn` : "…"}</b></>
        )}
        {truncated && <small> (chỉ đếm {MAX_PAGES * 100} đơn mới nhất)</small>}
      </div>
      <div className="legend" aria-hidden="true">
        <span>Ít</span>
        {[0, 1, 2, 3, 4, 5].map((v) => <i key={v} style={{ "--v": v } as CSSProperties} />)}
        <span>Nhiều{max > 0 ? ` (${max} đơn/ngày)` : ""}</span>
      </div>
    </div>
  );
}
