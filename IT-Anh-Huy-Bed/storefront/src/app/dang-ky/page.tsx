"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import {
  PasswordField,
  WakeButton,
  passwordRulesOk,
} from "@/components/ux/PasswordField";
import { ApiError, registerCustomer } from "@/lib/api-client";
import { SHOWROOM_EASE } from "@/components/ui/MotionPrimitives";

interface FieldErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const clearError = (key: keyof FieldErrors) => {
    if (fieldErrors[key])
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  const ready = Boolean(
    fullName.trim() &&
      email.trim() &&
      phone.trim() &&
      passwordRulesOk(password) &&
      confirmPassword === password
  );

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    if (!fullName.trim()) {
      errors.fullName = "Vui lòng nhập họ và tên.";
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = "Vui lòng nhập địa chỉ email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Định dạng email chưa hợp lệ.";
    }
    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      errors.phone = "Vui lòng nhập số điện thoại.";
    } else if (!/^[0-9+\s.-]{9,15}$/.test(trimmedPhone)) {
      errors.phone = "Số điện thoại phải gồm 9–15 chữ số.";
    }
    if (!password) {
      errors.password = "Vui lòng nhập mật khẩu.";
    } else if (!passwordRulesOk(password)) {
      errors.password = "Mật khẩu cần từ 8 ký tự, có chữ số và ký tự đặc biệt.";
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = "Mật khẩu xác nhận không khớp.";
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
      const auth = await registerCustomer({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
      });
      setDone(true);
      await new Promise((r) => setTimeout(r, 650));
      if (auth?.accessToken) {
        router.push("/tai-khoan");
      } else {
        router.push("/dang-nhap");
      }
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) {
          setFieldErrors({
            fullName: err.fieldErrors.fullName,
            email: err.fieldErrors.email,
            phone: err.fieldErrors.phone,
            password: err.fieldErrors.password,
          });
        }
        if (err.status === 409) {
          setFormError(
            "Email hoặc số điện thoại này đã được đăng ký. Vui lòng đăng nhập hoặc dùng thông tin khác."
          );
        } else {
          setFormError(err.detail);
        }
      } else {
        setFormError("Đăng ký thất bại. Vui lòng thử lại.");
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
              Quyền lợi thành viên mới
            </p>
            <h2 className="font-editorial mt-2 text-2xl font-semibold leading-snug text-white">
              Đăng ký miễn phí, mua sắm tiện lợi hơn
            </h2>
            <ul className="mt-5 space-y-2.5 text-xs text-white/85">
              {[
                "Tự động điền sẵn địa chỉ nhận hàng ở những lần mua tiếp theo",
                "Lưu giữ voucher giảm giá độc quyền theo từng đợt khuyến mãi",
                "Tra cứu tập trung toàn bộ đơn hàng và thời hạn bảo hành",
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
            Tạo tài khoản mới
          </p>
          <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[26px]">
            Đăng ký tài khoản
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Lưu sẵn sổ địa chỉ giao hàng và theo dõi toàn bộ lịch sử đơn hàng.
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
              id="register-fullname"
              type="text"
              label="Họ và tên"
              placeholder="Nguyễn Văn A"
              autoComplete="name"
              value={fullName}
              onChange={(v) => {
                setFullName(v);
                clearError("fullName");
              }}
              error={fieldErrors.fullName}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <PasswordField
                id="register-email"
                type="email"
                label="Email"
                name="email"
                placeholder="ban@email.com"
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(v) => {
                  setEmail(v);
                  clearError("email");
                }}
                error={fieldErrors.email}
              />
              <PasswordField
                id="register-phone"
                type="tel"
                label="Số điện thoại"
                placeholder="09xxxxxxxx"
                autoComplete="tel"
                inputMode="tel"
                value={phone}
                onChange={(v) => {
                  setPhone(v);
                  clearError("phone");
                }}
                error={fieldErrors.phone}
              />
            </div>
            <PasswordField
              id="register-password"
              name="password"
              label="Mật khẩu"
              placeholder="Tối thiểu 8 ký tự"
              autoComplete="new-password"
              strength
              value={password}
              onChange={(v) => {
                setPassword(v);
                clearError("password");
              }}
              error={fieldErrors.password}
            />
            <PasswordField
              id="register-confirm-password"
              label="Nhập lại mật khẩu"
              placeholder="Nhập lại mật khẩu"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(v) => {
                setConfirmPassword(v);
                clearError("confirmPassword");
              }}
              error={fieldErrors.confirmPassword}
            />
            <WakeButton
              ready={ready}
              busy={submitting}
              done={done}
              readyText="Đã đủ điều kiện, có thể đăng ký"
              doneText="Đăng ký thành công"
            >
              {submitting ? "Đang tạo tài khoản..." : "Đăng ký tài khoản"}
            </WakeButton>
          </form>

          <p className="mt-6 border-t border-[var(--border-subtle)] pt-5 text-center text-sm text-[var(--text-secondary)]">
            Đã có tài khoản?{" "}
            <Link
              href="/dang-nhap"
              className="font-semibold text-[var(--brand-gold-deep)] hover:text-[var(--brand-primary)]"
            >
              Đăng nhập
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
