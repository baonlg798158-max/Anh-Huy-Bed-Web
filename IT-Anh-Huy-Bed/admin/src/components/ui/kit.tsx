"use client";

import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { AdminApiError } from "@/lib/admin-api";

export const inputCls =
  "h-9 w-full rounded border border-[var(--border-subtle)] bg-white px-2.5 text-sm transition-[box-shadow,border-color] duration-200 ease-out focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/30 focus:border-[var(--brand-primary)]/40";
export const btnPrimary =
  "inline-flex h-9 items-center justify-center gap-2 rounded bg-[var(--brand-primary)] px-4 text-sm font-medium text-white transition-[background-color,transform,box-shadow] duration-200 ease-out hover:bg-[var(--brand-primary-hover)] hover:shadow-md hover:-translate-y-px active:translate-y-0 active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none";
export const btnGhost =
  "inline-flex h-9 items-center justify-center gap-2 rounded border border-[var(--border-subtle)] bg-white px-3 text-sm font-medium text-[var(--text-primary)] transition-[background-color,border-color,transform,box-shadow] duration-200 ease-out hover:bg-[var(--bg-page)] hover:border-[var(--brand-primary)]/40 hover:shadow-sm active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none";

export function errText(err: unknown, fallback: string) {
  return err instanceof AdminApiError ? err.detail : fallback;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-[var(--text-secondary)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
          {title && <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 block text-xs font-medium text-[var(--text-primary)]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[var(--text-secondary)]">{hint}</span>}
    </label>
  );
}

export function Notice({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  const Icon = msg.ok ? CheckCircle2 : AlertCircle;
  return (
    <div
      role={msg.ok ? "status" : "alert"}
      className={`flex items-start gap-2 rounded border px-3 py-2 text-sm ${
        msg.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800"
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="whitespace-pre-line">{msg.text}</span>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center gap-2 p-6 text-sm text-[var(--text-secondary)]">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang tải...
    </div>
  );
}

export const thCls = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]";
export const tdCls = "px-3 py-2 align-top text-sm";
