"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { PasswordField, WakeButton } from "@/components/ux/PasswordField";
import { ApiError, loginCustomer } from "@/lib/api-client";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";

interface FieldErrors {
  email?: string;
  password?: string;
}

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = "Vui lòng nhập email đăng nhập.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Định dạng email chưa hợp lệ.";
    }
    if (!password) {
      errors.password = "Vui lòng nhập mật khẩu.";
    }
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await loginCustomer({
        email: email.trim(),
        password,
      });
      setDone(true);
      await new Promise((r) => setTimeout(r, 650));
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(next && /^\/(?![\/\\])/.test(next) ? next : "/tai-khoan");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) {
          setFieldErrors({
            email: err.fieldErrors.email,
            password: err.fieldErrors.password,
          });
        }
        if (err.status === 401) {
          setFormError("Email hoặc mật khẩu không chính xác.");
        } else {
          setFormError(err.detail);
        }
      } else {
        setFormError("Đăng nhập thất bại. Vui lòng thử lại.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      <div className="mx-auto grid max-w-4xl overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white shadow-[var(--shadow-card)] md:grid-cols-12">
        {/* Left Editorial Brand Panel (Slides in from left toward center) */}
        <motion.div
          initial={{ opacity: 0, x: -34 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.54, ease: SHOWROOM_EASE }}
          className="relative hidden flex-col justify-between overflow-hidden bg-[#121F32] p-8 text-white md:col-span-5 md:flex"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-bedroom.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0D1726]/95 via-[#132238]/80 to-[#132238]/65"
          />

          <div className="relative z-10 flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-badge.png"
              alt="Logo Ánh Huy Bed"
              width={40}
              height={40}
              className="h-10 w-10 rounded-full object-contain"
            />
            <div>
              <p className="text-base font-semibold leading-none">Ánh Huy</p>
              <p className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#E6CA93]">
                Chăn · Ga · Gối · Nệm
              </p>
            </div>
          </div>

          <div className="relative z-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E6CA93]">
              Thành viên Ánh Huy Bed
            </p>
            <h2 className="font-editorial mt-2 text-2xl font-semibold leading-snug text-white">
              Chăm sóc trọn vẹn từng giấc ngủ gia đình
            </h2>
            <ul className="mt-5 space-y-2.5 text-xs text-white/85">
              {[
                "Lưu sẵn sổ địa chỉ nhận hàng, đặt nhanh trong 10 giây",
                "Theo dõi hành trình đơn và lịch sử mua sắm",
                "Quản lý voucher ưu đãi và phiếu bảo hành điện tử",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E6CA93]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </motion.div>

        {/* Right Form Panel (Slides in from right toward center) */}
        <motion.div
          initial={{ opacity: 0, x: 34 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.54, delay: 0.06, ease: SHOWROOM_EASE }}
          className="p-6 sm:p-8 md:col-span-7 md:p-10"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
            Tài khoản khách hàng
          </p>
          <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[26px]">
            Đăng nhập tài khoản
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Đăng nhập để quản lý đơn hàng, mã giảm giá và sổ địa chỉ của bạn.
          </p>

          {formError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#DFA3A3] bg-[#FDF1F1] p-3.5 text-sm text-[#991B1B]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <PasswordField
              id="login-email"
              type="email"
              label="Email"
              name="email"
              placeholder="ban@email.com"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(v) => {
                setEmail(v);
                if (fieldErrors.email)
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
              }}
              error={fieldErrors.email}
            />
            <PasswordField
              id="login-password"
              name="password"
              label="Mật khẩu"
              placeholder="Nhập mật khẩu của bạn"
              autoComplete="current-password"
              value={password}
              onChange={(v) => {
                setPassword(v);
                if (fieldErrors.password)
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={fieldErrors.password}
            />
            <WakeButton
              ready={Boolean(email.trim() && password)}
              busy={submitting}
              done={done}
              readyText="Đã sẵn sàng đăng nhập"
              doneText="Đăng nhập thành công"
            >
              {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
            </WakeButton>
          </form>

          <p className="mt-6 border-t border-[var(--border-subtle)] pt-5 text-center text-sm text-[var(--text-secondary)]">
            Chưa có tài khoản?{" "}
            <Link
              href="/dang-ky"
              className="font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
            >
              Đăng ký ngay
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
