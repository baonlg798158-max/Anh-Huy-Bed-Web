"use client";

import { useId } from "react";
import { Banknote, QrCode, Smartphone } from "lucide-react";

export interface PaymentOption<V extends string> {
  value: V;
  title: string;
  hint: string;
  mark: "qr" | "cod" | "momo";
}

interface Props<V extends string> {
  legend: React.ReactNode;
  options: PaymentOption<V>[];
  value: V;
  onChange: (v: V) => void;
}

export function PaymentMethodCards<V extends string>({
  legend,
  options,
  value,
  onChange,
}: Props<V>) {
  const name = `pay-${useId().replace(/:/g, "")}`;

  return (
    <fieldset>
      <legend className="block text-sm font-semibold text-[var(--text-primary)]">
        {legend}
      </legend>
      <div className="mt-2.5 space-y-2.5" role="radiogroup">
        {options.map((opt) => {
          const selected = opt.value === value;
          const Icon =
            opt.mark === "qr"
              ? QrCode
              : opt.mark === "momo"
                ? Smartphone
                : Banknote;
          return (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border p-3.5 transition-all ${
                selected
                  ? "border-[var(--brand-primary)] bg-[var(--bg-page)] ring-1 ring-[var(--brand-primary)]"
                  : "border-[var(--border-subtle)] bg-white hover:border-[var(--border-strong)]"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={selected}
                onChange={() => onChange(opt.value)}
                className="mt-1 h-4 w-4 accent-[var(--brand-primary)]"
              />
              <span
                aria-hidden="true"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  opt.mark === "momo"
                    ? "bg-[#FCE8F1] text-[#A50064]"
                    : opt.mark === "qr"
                      ? "bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]"
                      : "bg-[var(--bg-sprout-soft)] text-[var(--brand-sage)]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[var(--text-primary)]">
                  {opt.title}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">
                  {opt.hint}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
