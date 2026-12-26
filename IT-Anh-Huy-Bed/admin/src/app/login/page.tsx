"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { AdminApiError, adminApi } from "@/lib/admin-api";
import { PasswordField, WakeButton } from "@/components/ux/PasswordField";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setErrorStatus(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Vui lòng nhập email (hoặc mã nhân viên) và mật khẩu.");
      return;
    }

    setSubmitting(true);
    try {
      await adminApi.login({ email: trimmedEmail, password });
      setDone(true);
      await new Promise((r) => setTimeout(r, 650));
      router.replace("/");
    } catch (err) {
      if (err instanceof AdminApiError) {
        setErrorStatus(err.status);
        if (err.status === 423) {
          setErrorMessage(
            err.detail ||
              "Tài khoản tạm thời bị khóa do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau."
          );
        } else if (err.status === 401) {
          setErrorMessage(
            err.detail || "Email hoặc mật khẩu không chính xác."
          );
        } else if (err.status === 403) {
          setErrorMessage(
            err.detail || "Tài khoản không có quyền truy cập hệ thống quản trị."
          );
        } else {
          setErrorMessage(err.detail);
        }
      } else {
        setErrorMessage(
          "Không thể kết nối tới Backend API. Vui lòng kiểm tra máy chủ đang chạy."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
      <section className="w-full max-w-md rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-primary)]">
              Đăng nhập Quản trị — Ánh Huy Bed
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Admin OMS / ERP · Xác thực JWT &amp; RBAC
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium">
                {errorStatus === 423
                  ? "Tài khoản đang bị tạm khóa (423)"
                  : errorStatus === 403
                    ? "Truy cập bị từ chối (403)"
                    : errorStatus === 401
                      ? "Đăng nhập thất bại (401)"
                      : "Lỗi đăng nhập"}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed">{errorMessage}</p>
            </div>
          </div>
        )}

        <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
          <PasswordField
            id="email"
            name="email"
            type="text"
            label="Email hoặc mã nhân viên"
            autoComplete="username"
            required
            value={email}
            onChange={setEmail}
          />
          <PasswordField
            id="password"
            name="password"
            label="Mật khẩu"
            autoComplete="current-password"
            required
            value={password}
            onChange={setPassword}
          />
          <WakeButton
            ready={Boolean(email.trim() && password)}
            busy={submitting}
            done={done}
            readyText="Đã sẵn sàng đăng nhập"
            doneText="Đăng nhập thành công"
          >
            {submitting ? "Đang xác thực..." : "Đăng nhập"}
          </WakeButton>
        </form>
        <Link href="/forgot-password" className="mt-4 block text-center text-sm text-[var(--brand-primary)] hover:underline">
          Quên mật khẩu?
        </Link>
      </section>
    </main>
  );
}
