"use client";

import { useId, useState } from "react";
import { Check, Eye, EyeOff, Loader2 } from "lucide-react";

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
  type?: "password" | "text" | "email" | "tel";
  error?: string;
  strength?: boolean;
  required?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  placeholder?: string;
}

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
  placeholder,
}: FieldProps) {
  const auto = useId();
  const uid = id ?? `field-${auto.replace(/:/g, "")}`;
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  const lv = strength ? passwordScore(value) : 0;

  return (
    <div>
      <label
        htmlFor={uid}
        className="block text-sm font-medium text-[var(--text-primary)]"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={uid}
          name={name}
          type={isPw ? (show ? "text" : "password") : type}
          autoComplete={autoComplete}
          value={value}
          required={required}
          inputMode={inputMode}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? `${uid}-err` : undefined}
          className={`h-11 w-full rounded-lg border bg-white px-3.5 text-sm text-[var(--text-primary)] transition outline-none ${
            isPw ? "pr-11" : ""
          } ${
            error
              ? "border-[#C93B2B] focus:border-[#C93B2B]"
              : "border-[var(--border-subtle)] focus:border-[var(--brand-primary)]"
          }`}
        />
        {isPw && (
          <button
            type="button"
            aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            aria-pressed={show}
            onClick={() => setShow((s) => !s)}
            className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          >
            {show ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {error && (
        <p id={`${uid}-err`} role="alert" className="mt-1 text-xs font-medium text-[#991B1B]">
          {error}
        </p>
      )}

      {strength && (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div
              className="grid flex-1 grid-cols-4 gap-1.5"
              role="meter"
              aria-label="Độ mạnh mật khẩu"
              aria-valuemin={0}
              aria-valuemax={4}
              aria-valuenow={lv}
            >
              {[0, 1, 2, 3].map((k) => (
                <span
                  key={k}
                  className={`h-1.5 rounded-full transition-colors ${
                    k < lv
                      ? lv >= 3
                        ? "bg-[var(--brand-sage)]"
                        : "bg-[var(--brand-gold)]"
                      : "bg-[var(--border-subtle)]"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {LV[lv] || "Chưa nhập"}
            </span>
          </div>
          <ul className="space-y-1">
            {RULES.map((r) => {
              const ok = r.test(value);
              return (
                <li
                  key={r.label}
                  className={`flex items-center gap-1.5 text-xs ${
                    ok ? "font-medium text-[var(--brand-sage)]" : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Check
                    className={`h-3.5 w-3.5 shrink-0 ${ok ? "opacity-100" : "opacity-35"}`}
                    aria-hidden="true"
                  />
                  <span>{r.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

interface WakeProps {
  ready: boolean;
  busy?: boolean;
  done?: boolean;
  children: React.ReactNode;
  readyText?: string;
  doneText?: string;
}

export function WakeButton({ ready, busy, done, children, doneText }: WakeProps) {
  return (
    <button
      type="submit"
      disabled={busy || done}
      className={`btn-cta mt-2 w-full ${
        done
          ? "!bg-[var(--brand-sage)]"
          : ready
            ? ""
            : "opacity-90"
      } disabled:cursor-not-allowed disabled:opacity-70`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {done ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
      <span>{done && doneText ? doneText : children}</span>
    </button>
  );
}
