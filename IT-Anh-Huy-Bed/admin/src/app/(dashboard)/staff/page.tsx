"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Eye, EyeOff, KeyRound, Plus, RefreshCw, UserCheck, UserX } from "lucide-react";
import { adminApi } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/format";
import type { Branch } from "@/lib/types";
import { opsApi, type RoleOption, type Staff, type StaffRequest } from "@/lib/ops-api";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const EMPTY: StaffRequest = { email: "", fullName: "", phone: "", roleCode: "SALES_STAFF", branchId: null, staffCode: "", password: "" };

/** Random password that meets the rule (≥10 chars, letters and digits), without look-alike characters. */
function randomPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ";
  const digits = "23456789";
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [...Array(8)].map(() => pick(letters)).concat([pick(digits), pick(digits), pick(digits)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

/** Owner issues accounts here. New staff get a one-time link to set their own password (also emailed when SMTP is set). */
export default function StaffPage() {
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [form, setForm] = useState<StaffRequest & { id?: number }>(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [link, setLink] = useState<{ name: string; url: string; emailed: boolean } | null>(null);
  const [created, setCreated] = useState<{ name: string; code: string; email: string; password: string } | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, r, b] = await Promise.all([opsApi.staff(), opsApi.roles(), adminApi.listBranches()]);
      setStaff(s);
      setRoles(r);
      setBranches(b);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được danh sách nhân viên (chỉ chủ cửa hàng xem được).") });
      setStaff([]);
    }
  }, []);
  useEffect(() => void load(), [load]);

  function edit(s: Staff) {
    setForm({ id: s.id, email: s.email, fullName: s.fullName, phone: s.phone ?? "", roleCode: s.roles[0]?.roleCode ?? "SALES_STAFF", branchId: s.roles[0]?.branchId ?? null, staffCode: s.staffCode, password: "" });
    setShowForm(true);
    setLink(null);
    setCreated(null);
  }

  async function save() {
    setMsg(null);
    setBusy(true);
    try {
      const pw = form.password ?? "";
      const body: StaffRequest = { ...form, phone: form.phone ?? "", staffCode: form.staffCode?.trim() || null, password: null, branchId: form.roleCode === "SUPER_ADMIN" ? null : form.branchId ?? branches.find((b) => b.defaultBranch)?.id ?? null };
      if (form.id) {
        await opsApi.updateStaff(form.id, body);
        if (pw) await opsApi.setStaffPassword(form.id, pw);
        setMsg({ ok: true, text: pw ? "Đã cập nhật nhân viên và đổi mật khẩu (nhân viên bị đăng xuất, đăng nhập lại bằng mật khẩu mới)." : "Đã cập nhật nhân viên." });
      } else {
        const r = await opsApi.createStaff({ ...body, password: pw || null });
        if (r.setupLink) setLink({ name: r.staff.fullName, url: r.setupLink, emailed: r.emailSent });
        else setCreated({ name: r.staff.fullName, code: r.staff.staffCode, email: r.staff.email, password: pw });
      }
      setShowPw(false);
      setShowForm(false);
      setForm(EMPTY);
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được.") });
    } finally {
      setBusy(false);
    }
  }

  async function toggle(s: Staff) {
    const next = s.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    if (next === "DISABLED" && !window.confirm(`Khóa tài khoản ${s.fullName}? Họ sẽ bị đăng xuất ngay.`)) return;
    try {
      await opsApi.updateStaff(s.id, { status: next });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đổi được trạng thái.") });
    }
  }

  async function resetLink(s: Staff) {
    try {
      const r = await opsApi.staffResetLink(s.id);
      setLink({ name: s.fullName, url: r.setupLink ?? "", emailed: r.emailSent });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tạo được link.") });
    }
  }

  return (
    <main className="space-y-5">
      <PageHeader
        title="Nhân viên & phân quyền"
        subtitle="Chỉ chủ cửa hàng cấp tài khoản. Mỗi lần nhân viên đăng nhập, email chủ cửa hàng nhận thông báo."
        actions={<button type="button" className={btnPrimary} onClick={() => { setForm(EMPTY); setShowForm(true); setLink(null); setCreated(null); }}><Plus className="h-4 w-4" /> Thêm nhân viên</button>}
      />
      <Notice msg={msg} />
      {link && (
        <Card title={`Link đặt mật khẩu cho ${link.name}`}>
          <p className="text-sm text-[var(--text-secondary)]">
            {link.emailed ? "Đã gửi email cho nhân viên. " : "Chưa cấu hình email gửi đi, hãy gửi link này qua Zalo. "}
            Link dùng 1 lần, hết hạn sau 48 giờ.
          </p>
          <div className="mt-2 flex gap-2">
            <input readOnly className={`${inputCls} font-mono text-xs`} value={link.url} onFocus={(e) => e.target.select()} />
            <button type="button" className={btnGhost} onClick={() => { if (navigator.clipboard?.writeText) { void navigator.clipboard.writeText(link.url); } else { const ta = document.createElement("textarea"); ta.value = link.url; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); } }}><Copy className="h-4 w-4" /> Chép</button>
          </div>
        </Card>
      )}
      {created && (
        <Card title={`Đã tạo tài khoản cho ${created.name}`}>
          <p className="text-sm text-[var(--text-secondary)]">Gửi thông tin này cho nhân viên. Mật khẩu chỉ hiện lần này, hệ thống không lưu bản đọc được.</p>
          <div className="mt-2 grid gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-sm">
            <div>Mã nhân viên: <b>{created.code}</b></div>
            <div>Email: {created.email}</div>
            <div>Mật khẩu: <b>{created.password}</b></div>
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" className={btnGhost} onClick={() => { const txt = `Mã nhân viên: ${created.code}\nEmail: ${created.email}\nMật khẩu: ${created.password}\nĐăng nhập: ${window.location.origin}/login`; if (navigator.clipboard?.writeText) { void navigator.clipboard.writeText(txt); } else { const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); } }}><Copy className="h-4 w-4" /> Chép thông tin</button>
            <button type="button" className={btnGhost} onClick={() => setCreated(null)}>Đóng</button>
          </div>
        </Card>
      )}
      {showForm && (
        <Card title={form.id ? "Sửa nhân viên" : "Nhân viên mới"}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Mã nhân viên" hint={form.id ? "Có thể dùng mã này thay email để đăng nhập." : "Để trống để tự sinh (NV0001, NV0002...)."}>
              <input className={`${inputCls} font-mono uppercase`} maxLength={20} placeholder="Tự sinh" value={form.staffCode ?? ""} onChange={(e) => setForm({ ...form, staffCode: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Họ tên *"><input className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
            <Field label="Email đăng nhập *"><input className={inputCls} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Số điện thoại"><input className={inputCls} value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Vai trò">
              <select className={inputCls} value={form.roleCode} onChange={(e) => setForm({ ...form, roleCode: e.target.value })}>
                {roles.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
              </select>
            </Field>
            <Field label="Chi nhánh được xem" hint="Nhân viên chỉ thấy đơn và kho của chi nhánh này.">
              <select className={inputCls} disabled={form.roleCode === "SUPER_ADMIN"} value={form.branchId ?? ""} onChange={(e) => setForm({ ...form, branchId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Chi nhánh mặc định</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field
              label={form.id ? "Đặt mật khẩu mới" : "Mật khẩu"}
              hint={form.id ? "Để trống nếu không đổi. Ít nhất 10 ký tự, có chữ và số." : "Ít nhất 10 ký tự, có chữ và số. Để trống thì hệ thống tạo link để nhân viên tự đặt."}
            >
              <div className="flex gap-1">
                <input className={`${inputCls} font-mono`} type={showPw ? "text" : "password"} autoComplete="new-password" value={form.password ?? ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <button type="button" className={btnGhost} aria-label={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"} onClick={() => setShowPw((v) => !v)}>{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                <button type="button" className={btnGhost} title="Tạo mật khẩu ngẫu nhiên" aria-label="Tạo mật khẩu ngẫu nhiên" onClick={() => { setForm({ ...form, password: randomPassword() }); setShowPw(true); }}><RefreshCw className="h-4 w-4" /></button>
              </div>
            </Field>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>{busy ? "Đang lưu..." : "Lưu"}</button>
            <button type="button" className={btnGhost} onClick={() => setShowForm(false)}>Đóng</button>
          </div>
        </Card>
      )}
      <Card>
        {staff === null ? <Loading /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-[var(--border-subtle)]">
                <tr><th className={thCls}>Mã</th><th className={thCls}>Nhân viên</th><th className={thCls}>Vai trò / chi nhánh</th><th className={thCls}>Đăng nhập gần nhất</th><th className={thCls}>Trạng thái</th><th className={thCls} /></tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id} className="border-b border-[var(--border-subtle)] last:border-0">
                    <td className={`${tdCls} font-mono text-xs`}>{s.staffCode}</td>
                    <td className={tdCls}><div className="font-medium">{s.fullName}{s.owner && " (chủ)"}</div><div className="text-xs text-[var(--text-secondary)]">{s.email}{s.phone ? ` · ${s.phone}` : ""}</div></td>
                    <td className={tdCls}>{s.roles.map((r) => <div key={r.roleCode + r.branchId}>{r.roleName}{r.branchName ? ` · ${r.branchName}` : ""}</div>)}</td>
                    <td className={tdCls}>{s.lastLoginAt ? formatDateTime(s.lastLoginAt) : "Chưa"}</td>
                    <td className={tdCls}><span className={`rounded px-2 py-0.5 text-xs font-medium ${s.status === "ACTIVE" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{s.status === "ACTIVE" ? "Hoạt động" : "Đã khóa"}</span></td>
                    <td className={`${tdCls} whitespace-nowrap text-right`}>
                      {!s.owner && (
                        <div className="inline-flex gap-1">
                          <button type="button" className={btnGhost} onClick={() => edit(s)}>Sửa</button>
                          <button type="button" className={btnGhost} title="Tạo link đặt lại mật khẩu" onClick={() => void resetLink(s)}><KeyRound className="h-4 w-4" /></button>
                          <button type="button" className={btnGhost} title={s.status === "ACTIVE" ? "Khóa" : "Mở khóa"} onClick={() => void toggle(s)}>
                            {s.status === "ACTIVE" ? <UserX className="h-4 w-4 text-[var(--status-danger)]" /> : <UserCheck className="h-4 w-4" />}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
