"use client";

import { useState } from "react";
import { Card, Field, Notice, PageHeader, btnPrimary, errText, inputCls } from "@/components/ui/kit";
import { opsApi } from "@/lib/ops-api";
import { useAdminUser } from "@/lib/admin-user";

/** Tài khoản của chính mình: xem thông tin và đổi mật khẩu (nhân viên nào cũng mở được). */
export default function AccountPage() {
  const user = useAdminUser();
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function changePassword() {
    if (pw.next !== pw.again) return setMsg({ ok: false, text: "Mật khẩu mới nhập lại không khớp." });
    setBusy(true);
    try {
      await opsApi.changePassword(pw.current, pw.next);
      setPw({ current: "", next: "", again: "" });
      setMsg({ ok: true, text: "Đã đổi mật khẩu." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đổi được mật khẩu.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="space-y-5">
      <PageHeader title="Tài khoản của tôi" subtitle={user ? `${user.fullName} · ${user.email}` : undefined} />
      <Notice msg={msg} />
      <Card title="Đổi mật khẩu">
        <div className="grid max-w-3xl gap-3 sm:grid-cols-3">
          <Field label="Mật khẩu hiện tại"><input type="password" autoComplete="current-password" className={inputCls} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="Mật khẩu mới" hint="Ít nhất 10 ký tự, có chữ và số."><input type="password" autoComplete="new-password" className={inputCls} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          <Field label="Nhập lại"><input type="password" autoComplete="new-password" className={inputCls} value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></Field>
        </div>
        <button type="button" disabled={busy} className={`${btnPrimary} mt-4`} onClick={() => void changePassword()}>Đổi mật khẩu</button>
      </Card>
    </main>
  );
}
