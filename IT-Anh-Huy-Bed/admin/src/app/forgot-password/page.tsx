"use client";

import { useState } from "react";
import Link from "next/link";
import { opsApi } from "@/lib/ops-api";
import { Field, Notice, btnPrimary, inputCls } from "@/components/ui/kit";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await opsApi.forgotPassword(email.trim()).catch(() => undefined);
    setSent(true); // same answer whether or not the email exists
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-4">
      <section className="w-full max-w-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
        <h1 className="mb-1 text-lg font-semibold">Quên mật khẩu</h1>
        <p className="mb-5 text-sm text-[var(--text-secondary)]">Nhập email đăng nhập, hệ thống gửi link đặt lại mật khẩu. Nếu chưa nhận được, hãy nhờ chủ cửa hàng tạo link trong mục Nhân viên.</p>
        {sent ? (
          <Notice msg={{ ok: true, text: "Nếu email có trong hệ thống, link đặt lại mật khẩu đã được gửi (hiệu lực 1 giờ)." }} />
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field label="Email"><input type="email" required autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <button type="submit" className={`${btnPrimary} w-full`}>Gửi link</button>
          </form>
        )}
        <Link href="/login" className="mt-4 block text-center text-sm text-[var(--brand-primary)] hover:underline">Quay lại đăng nhập</Link>
      </section>
    </main>
  );
}
