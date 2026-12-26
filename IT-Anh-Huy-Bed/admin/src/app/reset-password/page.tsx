"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { opsApi } from "@/lib/ops-api";
import { Field, Notice, btnPrimary, errText, inputCls } from "@/components/ui/kit";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== again) return setMsg({ ok: false, text: "Hai mật khẩu không khớp." });
    setBusy(true);
    setMsg(null);
    try {
      await opsApi.resetPassword(token, pw);
      setDone(true);
    } catch (err) {
      setMsg({ ok: false, text: errText(err, "Link không hợp lệ hoặc đã hết hạn.") });
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <Notice msg={{ ok: false, text: "Thiếu mã trong đường link. Hãy mở lại link trong email hoặc tin nhắn." }} />;
  if (done)
    return (
      <div className="space-y-4">
        <Notice msg={{ ok: true, text: "Đã đặt mật khẩu. Bạn có thể đăng nhập." }} />
        <Link href="/login" className={`${btnPrimary} w-full`}>Đăng nhập</Link>
      </div>
    );
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Mật khẩu mới" hint="Ít nhất 10 ký tự, gồm chữ và số.">
        <input type="password" autoComplete="new-password" required className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} />
      </Field>
      <Field label="Nhập lại mật khẩu">
        <input type="password" autoComplete="new-password" required className={inputCls} value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
      <Notice msg={msg} />
      <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Đang lưu..." : "Đặt mật khẩu"}</button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-4">
      <section className="w-full max-w-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
        <h1 className="mb-1 text-lg font-semibold">Đặt mật khẩu</h1>
        <p className="mb-5 text-sm text-[var(--text-secondary)]">Ánh Huy Bed · Quản trị</p>
        <Suspense fallback={null}>
          <ResetForm />
        </Suspense>
      </section>
    </main>
  );
}
