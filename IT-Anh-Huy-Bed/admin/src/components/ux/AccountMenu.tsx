// Lucian UX/UI Prompt #408 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#408
"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import "./ux-base.css";
import "./u408.css";

interface Props {
  name: string;
  email: string;
  roles?: string[];
  onSettings: () => void;
  onLogout: () => void;
  loggingOut?: boolean;
}

function initials(name: string) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "?";
  return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0].slice(0, 2)).toUpperCase();
}

const vi = (i: number) => ({ "--i": i }) as CSSProperties;

/** Nút ảnh đại diện ở đầu trang Admin: bấm thì menu tài khoản bung ra (tên, cài đặt, đăng xuất). */
export function AccountMenu({ name, email, roles, onSettings, onLogout, loggingOut }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const av = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  const its = () => items.current.filter((b): b is HTMLButtonElement => !!b);
  const pendingFocus = useRef<number | null>(null);
  function show(focusAt?: number) {
    pendingFocus.current = focusAt ?? null;
    setOpen(true);
  }
  // Menu chỉ nhận tiêu điểm sau khi đã hiện (is-open), nên đặt tiêu điểm sau lần vẽ đó.
  useEffect(() => {
    if (!open || pendingFocus.current == null) return;
    const l = its();
    l[(pendingFocus.current + l.length) % l.length]?.focus({ preventScroll: true });
    pendingFocus.current = null;
  }, [open]);
  function hide(back?: boolean) {
    setOpen(false);
    if (back) av.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) hide(); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const l = its();
    const i = l.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") { e.preventDefault(); l[(i + 1) % l.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); l[(i - 1 + l.length) % l.length].focus(); }
    else if (e.key === "Home") { e.preventDefault(); l[0].focus(); }
    else if (e.key === "End") { e.preventDefault(); l[l.length - 1].focus(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hide(true); }
    else if (e.key === "Tab") hide();
  }

  return (
    <div ref={root} className={`ux u408 ${open ? "is-open" : ""}`}>
      <div className="u408-w">
        <button ref={av} type="button" className="u408-av" aria-label={`Mở menu tài khoản của ${name}`} aria-haspopup="menu"
          aria-expanded={open} aria-controls={menuId} title={name}
          onClick={() => (open ? hide() : show())}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(e.key === "ArrowDown" ? 0 : -1); }
            else if (e.key === "Escape" && open) { e.stopPropagation(); hide(); }
          }}>
          {initials(name)}
        </button>
        <span className="u408-dot" aria-hidden="true" />
        <div id={menuId} className="u408-m" role="menu" aria-label="Menu tài khoản" onKeyDown={onMenuKey}>
          <div className="u408-hd" style={vi(0)}>
            <b>{name}</b>
            <span>{email}</span>
            {roles && roles.length > 0 && <span>{roles.join(" · ")}</span>}
          </div>
          <button ref={(b) => { items.current[0] = b; }} type="button" className="u408-it" role="menuitem" tabIndex={-1} style={vi(1)}
            onClick={() => { hide(true); onSettings(); }}>
            <svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="6.2" r="3.2" /><path d="M3 16c.6-3.2 3-5 6-5s5.4 1.8 6 5" /></svg>
            <span>Tài khoản &amp; mật khẩu</span>
          </button>
          <div className="u408-hr" role="separator" style={vi(2)} />
          <button ref={(b) => { items.current[1] = b; }} type="button" className="u408-it is-out" role="menuitem" tabIndex={-1} style={vi(3)}
            disabled={loggingOut} onClick={() => { hide(); onLogout(); }}>
            <svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 3H4.5A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H7" /><path d="M11.5 12.5 15 9l-3.5-3.5M15 9H7.5" /></svg>
            <span>{loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
