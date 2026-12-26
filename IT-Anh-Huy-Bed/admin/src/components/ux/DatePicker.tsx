// Lucian UX/UI Prompt #431 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#431
"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import "./ux-base.css";
import "./u431.css";

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const WDF = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function parse(s?: string | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
const key = (d: Date) => d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
const mIdx = (d: Date) => d.getFullYear() * 12 + d.getMonth();
const ariaOf = (d: Date) => `${WDF[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
const shown = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const startOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Props {
  /** yyyy-mm-dd, hoặc "" khi chưa chọn. */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  "aria-label"?: string;
  /** Lớp của ô bấm (thường là inputCls của trang). */
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Cho phép xoá ngày (ô không bắt buộc). */
  clearable?: boolean;
  /** Mở lịch canh phải (ô nằm sát mép phải). */
  alignEnd?: boolean;
}

/** Ô chọn ngày của Admin: bấm mở lịch một tháng, vòng chọn nảy sang ngày được bấm, đổi tháng thì lịch trượt ngang. */
export function DatePicker({ value, onChange, min, max, id, className = "", placeholder = "Chọn ngày", disabled, clearable, alignEnd, ...rest }: Props) {
  const label = rest["aria-label"];
  const sel = parse(value);
  const lo = parse(min);
  const hi = parse(max);
  const today = startOfToday();
  const ok = (d: Date) => (!lo || key(d) >= key(lo)) && (!hi || key(d) <= key(hi));

  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => { const b = sel ?? today; return new Date(b.getFullYear(), b.getMonth(), 1); });
  const [dir, setDir] = useState(0);
  const [live, setLive] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const trig = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const selEl = useRef<HTMLElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const jump = useRef(true);
  const focusDay = useRef<number | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const popId = useId();

  const inView = (d: Date | null) => !!d && mIdx(d) === mIdx(view);

  function show() {
    const b = sel ?? today;
    setView(new Date(b.getFullYear(), b.getMonth(), 1));
    setDir(0);
    jump.current = true;
    focusDay.current = -1; // đặt tiêu điểm vào ngày đang có tabindex=0
    setOpen(true);
  }
  function hide(back: boolean) {
    clearTimeout(closeTimer.current);
    setOpen(false);
    if (back) trig.current?.focus({ preventScroll: true });
  }

  // Đặt vòng chọn lên ngày đang chọn; đổi tháng thì nhảy thẳng, cùng tháng thì nảy sang.
  useLayoutEffect(() => {
    if (!open) return;
    const s = selEl.current, g = gridRef.current;
    if (!s || !g) return;
    const b = sel && inView(sel) ? g.querySelector<HTMLButtonElement>(`[data-day="${sel.getDate()}"]`) : null;
    s.classList.toggle("is-jump", jump.current);
    if (b) { s.style.setProperty("--sx", `${b.offsetLeft}px`); s.style.setProperty("--sy", `${b.offsetTop}px`); }
    s.style.setProperty("--ss", b ? "1" : "0");
    if (jump.current) { void s.offsetWidth; s.classList.remove("is-jump"); jump.current = false; }
    if (focusDay.current !== null) {
      const f = focusDay.current === -1 ? g.querySelector<HTMLButtonElement>('.u431-d[tabindex="0"]') : g.querySelector<HTMLButtonElement>(`[data-day="${focusDay.current}"]`);
      f?.focus({ preventScroll: true });
      focusDay.current = null;
    }
  });

  // Lịch không được tràn ra ngoài màn hình (điện thoại, ô sát mép): dịch ngang cho vừa.
  useLayoutEffect(() => {
    const p = pop.current;
    if (!open || !p) return;
    p.style.translate = "";
    const r = p.getBoundingClientRect();
    let dx = 0;
    if (r.right > window.innerWidth - 8) dx = window.innerWidth - 8 - r.right;
    if (r.left + dx < 8) dx = 8 - r.left;
    if (dx) p.style.translate = `${dx}px 0`;
  }, [open]);

  // Bấm ra ngoài thì gập lại.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) hide(false); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  function pick(d: Date, focus: boolean) {
    if (!ok(d)) return;
    if (!inView(sel) || !inView(d)) jump.current = true;
    onChange(toIso(d));
    if (!reduced()) selEl.current?.animate([{ borderRadius: "50%", filter: "brightness(1.15)" }, { borderRadius: "50%", filter: "none" }], { duration: 400 });
    setLive(ariaOf(d));
    if (focus) focusDay.current = d.getDate();
  }

  function shift(n: number) {
    const nv = new Date(view.getFullYear(), view.getMonth() + n, 1);
    if ((lo && mIdx(nv) < mIdx(lo)) || (hi && mIdx(nv) > mIdx(hi))) return;
    jump.current = true;
    setDir(n);
    setView(nv);
  }

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".u431-d");
    if (!b) return;
    const cur = new Date(view.getFullYear(), view.getMonth(), +b.dataset.day!);
    const mv = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 } as Record<string, number>)[e.key];
    let nd: Date;
    if (mv) nd = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + mv);
    else if (e.key === "PageDown" || e.key === "PageUp") nd = new Date(cur.getFullYear(), cur.getMonth() + (e.key === "PageDown" ? 1 : -1), Math.min(cur.getDate(), 28));
    else return;
    e.preventDefault();
    e.stopPropagation();
    if (lo && key(nd) < key(lo)) nd = new Date(lo);
    if (hi && key(nd) > key(hi)) nd = new Date(hi);
    const d = mIdx(nd) - mIdx(view);
    if (d) { jump.current = true; setDir(d); setView(new Date(nd.getFullYear(), nd.getMonth(), 1)); }
    pick(nd, true);
  }

  // Ô ngày: một ô duy nhất có tabindex=0 (ngày chọn, rồi hôm nay, rồi ngày đầu tiên chọn được).
  const y = view.getFullYear(), m = view.getMonth();
  const off = new Date(y, m, 1).getDay(), n = new Date(y, m + 1, 0).getDate();
  const days = Array.from({ length: n }, (_, i) => new Date(y, m, i + 1));
  const tabDay =
    (sel && inView(sel) && ok(sel) && sel.getDate()) ||
    (inView(today) && ok(today) && today.getDate()) ||
    days.find(ok)?.getDate();

  return (
    <div ref={wrap} className="ux u431"
      onKeyDown={(e) => { if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); hide(true); } }}>
      <button ref={trig} id={id} type="button" disabled={disabled}
        className={`${className} u431-t ${sel ? "" : "is-empty"}`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popId : undefined}
        aria-label={label ? `${label}: ${sel ? ariaOf(sel) : "chưa chọn"}` : undefined}
        onClick={() => (open ? hide(false) : show())}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); show(); } }}>
        <span>{sel ? shown(sel) : placeholder}</span>
        <svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="3.5" width="13" height="12" rx="2.5" /><path d="M2.5 7.5h13M6 2v3M12 2v3" /></svg>
      </button>

      {open && (
        // preventDefault: ô nằm trong <label> thì bấm vào lịch không bị label chuyển thành bấm nút mở.
        <div ref={pop} id={popId} role="dialog" aria-label={label ? `Chọn ${label.toLowerCase()}` : "Chọn ngày"} className={`u431-pop ${alignEnd ? "is-end" : ""}`} onClick={(e) => e.preventDefault()}>
          <div className="u431-c">
            <div className="u431-hd">
              <b aria-live="polite">Tháng {m + 1} {y}</b>
              <button type="button" className="u431-nav" aria-label="Tháng trước" disabled={!!lo && mIdx(view) <= mIdx(lo)} onClick={() => shift(-1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg>
              </button>
              <button type="button" className="u431-nav" aria-label="Tháng sau" disabled={!!hi && mIdx(view) >= mIdx(hi)} onClick={() => shift(1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" /></svg>
              </button>
            </div>
            <div className="u431-wk" aria-hidden="true">{WD.map((w) => <span key={w}>{w}</span>)}</div>
            <div className="u431-gw">
              <i ref={selEl} className="u431-sel is-jump" aria-hidden="true" />
              <div ref={gridRef} key={mIdx(view)} role="grid" aria-label="Các ngày" onKeyDown={onGridKey}
                className={`u431-g ${dir > 0 ? "is-l" : dir < 0 ? "is-r" : ""}`}>
                {Array.from({ length: off }, (_, i) => <span key={`b${i}`} role="gridcell" />)}
                {days.map((d) => {
                  const isT = key(d) === key(today);
                  const isS = !!sel && key(d) === key(sel);
                  return (
                    <button key={d.getDate()} type="button" role="gridcell" className="u431-d" data-day={d.getDate()}
                      tabIndex={d.getDate() === tabDay ? 0 : -1} aria-selected={isS} aria-current={isT ? "date" : undefined}
                      aria-label={ariaOf(d) + (isT ? ", hôm nay" : "")} disabled={!ok(d)}
                      onClick={() => { pick(d, false); clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => hide(true), reduced() ? 0 : 320); }}>
                      {d.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>
            {clearable && (
              <div className="u431-ft">
                <span />
                <button type="button" disabled={!value} onClick={() => { onChange(""); hide(true); }}>Xoá ngày</button>
              </div>
            )}
          </div>
        </div>
      )}
      <p className="ux-live" role="status">{live}</p>
    </div>
  );
}
