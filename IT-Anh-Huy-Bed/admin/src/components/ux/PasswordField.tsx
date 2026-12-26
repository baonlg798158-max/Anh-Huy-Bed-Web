// Lucian UX/UI Prompt #404 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#404
"use client";

import { useEffect, useId, useRef, useState } from "react";
import "./ux-base.css";
import "./u404.css";

const LV = ["", "Yếu", "Tạm được", "Mạnh", "Rất mạnh"];
const RULES: { label: string; test: (v: string) => boolean }[] = [
  { label: "Từ 8 ký tự trở lên", test: (v) => v.length >= 8 },
  { label: "Có ít nhất 1 chữ số", test: (v) => /\d/.test(v) },
  { label: "Có ít nhất 1 ký tự đặc biệt (!@#…)", test: (v) => /[^A-Za-z0-9\s]/.test(v) },
];

export function passwordScore(v: string): number {
  if (!v) return 0;
  return Math.max(
    1,
    Number(v.length >= 8) +
      Number(/\d/.test(v)) +
      Number(/[^A-Za-z0-9\s]/.test(v)) +
      Number(v.length >= 12 || (/[a-z]/.test(v) && /[A-Z]/.test(v)))
  );
}

export function passwordRulesOk(v: string): boolean {
  return RULES.every((r) => r.test(v));
}

interface FieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  name?: string;
  /** "password" (có nút mắt) hoặc kiểu khác cho ô thường dùng chung khung */
  type?: "password" | "text" | "email" | "tel";
  error?: string;
  /** Hiện thanh độ mạnh 4 nấc + 3 điều kiện (dùng khi đặt mật khẩu mới) */
  strength?: boolean;
  required?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}

/** Ô nhập có nhãn nổi; với mật khẩu có nút mắt mở/nhắm và (tuỳ chọn) thanh độ mạnh. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  name,
  type = "password",
  error,
  strength = false,
  required,
  inputMode,
}: FieldProps) {
  const auto = useId();
  const uid = id ?? `u404${auto.replace(/:/g, "")}`;
  const [focus, setFocus] = useState(false);
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  const lv = strength ? passwordScore(value) : 0;
  const ruleIds = RULES.map((_, k) => `${uid}-r${k}`);
  const describedBy = [error ? `${uid}-err` : "", strength ? ruleIds.join(" ") : ""].filter(Boolean).join(" ") || undefined;

  return (
    <div className="ux u404" data-lv={strength ? lv : undefined}>
      <div
        className={`u404-f${focus ? " is-f" : ""}${focus || value ? " is-up" : ""}${error ? " is-err" : ""}${isPw ? "" : " no-eye"}`}
      >
        <input
          id={uid}
          name={name}
          className={`u404-in${isPw && !show ? "" : " is-plain"}`}
          type={isPw ? (show ? "text" : "password") : type}
          autoComplete={autoComplete}
          value={value}
          required={required}
          inputMode={inputMode}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
        />
        <label htmlFor={uid}>{label}</label>
        {isPw && (
          <button
            type="button"
            className="u404-eye"
            aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            aria-pressed={show}
            onClick={() => setShow((s) => !s)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <g className="lid">
                <path d="M2 10s3-5.2 8-5.2S18 10 18 10s-3 5.2-8 5.2S2 10 2 10z" />
                <circle cx="10" cy="10" r="2.4" />
              </g>
              <g className="lash">
                <path d="M3 10.4c2 2.4 4.4 3.4 7 3.4s5-1 7-3.4M6 13l-1 1.6M10 14v1.8M14 13l1 1.6" />
              </g>
            </svg>
          </button>
        )}
      </div>
      {error && (
        <p id={`${uid}-err`} className="u404-err" role="alert">
          {error}
        </p>
      )}
      {strength && (
        <>
          <div className="u404-st">
            <div
              className="u404-bars"
              role="meter"
              aria-label="Độ mạnh mật khẩu"
              aria-valuemin={0}
              aria-valuemax={4}
              aria-valuenow={lv}
              aria-valuetext={LV[lv] || "Chưa nhập"}
            >
              {[0, 1, 2, 3].map((k) => (
                <i key={k} className={k < lv ? "is-on" : undefined} />
              ))}
            </div>
            <em>{LV[lv]}</em>
          </div>
          <ul className="u404-rules">
            {RULES.map((r, k) => (
              <li key={r.label} id={ruleIds[k]} className={r.test(value) ? "is-ok" : undefined}>
                <svg viewBox="0 0 18 18" aria-hidden="true">
                  <circle cx="9" cy="9" r="8" />
                  <path d="M5.6 9.3l2.3 2.3 4.6-4.8" />
                </svg>
                <span>{r.label}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

interface WakeProps {
  /** Đủ điều kiện để bấm: nút "thức dậy" */
  ready: boolean;
  busy?: boolean;
  /** Thành công: nút thu thành vòng tròn có dấu tích */
  done?: boolean;
  children: React.ReactNode;
  readyText?: string;
  doneText?: string;
}

/** Nút gửi "ngủ" khi chưa đủ điều kiện, bật sáng khi đủ, thu thành dấu tích khi xong. */
export function WakeButton({ ready, busy, done, children, readyText, doneText }: WakeProps) {
  const [live, setLive] = useState("");
  const was = useRef(ready);
  useEffect(() => {
    if (ready && !was.current && readyText) setLive(readyText);
    was.current = ready;
  }, [ready, readyText]);
  useEffect(() => {
    if (done && doneText) setLive(doneText);
  }, [done, doneText]);

  return (
    <div className="ux">
      <button
        type="submit"
        className={`u404-go${ready ? " is-awake" : ""}${done ? " is-ok" : ""}`}
        aria-disabled={!ready || busy || done}
        onClick={(e) => {
          if (!ready || busy || done) e.preventDefault();
        }}
      >
        <span className="u404-lbl">
          {busy ? <i className="u404-spin" aria-hidden="true" /> : null}
          {children}
        </span>
        <svg className="u404-ck" viewBox="0 0 22 22" aria-hidden="true">
          <path d="M5.5 11.5l4 4L17 7.5" />
        </svg>
      </button>
      <p className="ux-live" role="status">
        {live}
      </p>
    </div>
  );
}
