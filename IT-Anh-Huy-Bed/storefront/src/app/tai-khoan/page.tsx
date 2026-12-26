"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  ApiError,
  createMyAddress,
  deleteMyAddress,
  ensureCustomerSession,
  getMyAddresses,
  getMyProfile,
  logoutCustomer,
  updateMyAddress,
  updateMyProfile,
} from "@/lib/api-client";
import type {
  CustomerAddress,
  CustomerAddressInput,
  CustomerProfile,
} from "@/lib/types";

const EMPTY_ADDRESS: CustomerAddressInput = {
  recipientName: "",
  phone: "",
  province: "",
  district: "",
  ward: "",
  streetAddress: "",
  isDefault: false,
};

export default function AccountPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileFieldErrors, setProfileFieldErrors] = useState<{
    fullName?: string;
    phone?: string;
  }>({});

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [addressForm, setAddressForm] =
    useState<CustomerAddressInput>(EMPTY_ADDRESS);
  const [addressFieldErrors, setAddressFieldErrors] = useState<
    Partial<Record<keyof CustomerAddressInput, string>>
  >({});
  const [addressError, setAddressError] = useState<string | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState<number | null>(
    null
  );

  const [loggingOut, setLoggingOut] = useState(false);

  const loadAccount = useCallback(async () => {
    if (!(await ensureCustomerSession())) {
      router.replace("/dang-nhap");
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const [prof, addrList] = await Promise.all([
        getMyProfile(),
        getMyAddresses(),
      ]);
      setProfile(prof);
      setFullName(prof.fullName ?? "");
      setPhone(prof.phone ?? "");
      setAddresses(Array.isArray(addrList) ? addrList : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/dang-nhap");
        return;
      }
      setLoadError(
        err instanceof ApiError
          ? err.detail
          : "Không thể tải thông tin tài khoản. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const errors: { fullName?: string; phone?: string } = {};
    if (!fullName.trim()) {
      errors.fullName = "Vui lòng nhập họ và tên.";
    }
    if (phone.trim() && !/^[0-9+\s.-]{9,15}$/.test(phone.trim())) {
      errors.phone = "Số điện thoại chưa hợp lệ (9–15 chữ số).";
    }
    setProfileFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setProfileSaving(true);
    try {
      const updated = await updateMyProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
      });
      setProfile(updated);
      setFullName(updated.fullName ?? "");
      setPhone(updated.phone ?? "");
      setProfileSuccess("Đã cập nhật hồ sơ thành công.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/dang-nhap");
        return;
      }
      setProfileError(
        err instanceof ApiError
          ? err.detail
          : "Không thể cập nhật hồ sơ. Vui lòng thử lại."
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const openCreateAddress = () => {
    setEditingAddressId(null);
    setAddressForm({
      ...EMPTY_ADDRESS,
      recipientName: profile?.fullName ?? "",
      phone: profile?.phone ?? "",
      isDefault: addresses.length === 0,
    });
    setAddressFieldErrors({});
    setAddressError(null);
    setShowAddressForm(true);
  };

  const openEditAddress = (addr: CustomerAddress) => {
    setEditingAddressId(addr.id);
    setAddressForm({
      recipientName: addr.recipientName,
      phone: addr.phone,
      province: addr.province,
      district: addr.district,
      ward: addr.ward,
      streetAddress: addr.streetAddress,
      isDefault: addr.isDefault,
    });
    setAddressFieldErrors({});
    setAddressError(null);
    setShowAddressForm(true);
  };

  const validateAddress = (
    input: CustomerAddressInput
  ): Partial<Record<keyof CustomerAddressInput, string>> => {
    const errors: Partial<Record<keyof CustomerAddressInput, string>> = {};
    if (!input.recipientName.trim())
      errors.recipientName = "Vui lòng nhập tên người nhận.";
    if (!input.phone.trim()) {
      errors.phone = "Vui lòng nhập số điện thoại nhận hàng.";
    } else if (!/^[0-9+\s.-]{9,15}$/.test(input.phone.trim())) {
      errors.phone = "Số điện thoại chưa hợp lệ.";
    }
    if (!input.province.trim()) errors.province = "Vui lòng nhập Tỉnh/Thành phố.";
    if (!input.district.trim()) errors.district = "Vui lòng nhập Quận/Huyện.";
    if (!input.ward.trim()) errors.ward = "Vui lòng nhập Phường/Xã.";
    if (!input.streetAddress.trim())
      errors.streetAddress = "Vui lòng nhập số nhà, tên đường.";
    return errors;
  };

  const handleSaveAddress = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAddressError(null);

    const errors = validateAddress(addressForm);
    setAddressFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload: CustomerAddressInput = {
      recipientName: addressForm.recipientName.trim(),
      phone: addressForm.phone.trim(),
      province: addressForm.province.trim(),
      district: addressForm.district.trim(),
      ward: addressForm.ward.trim(),
      streetAddress: addressForm.streetAddress.trim(),
      isDefault: addressForm.isDefault,
    };

    setAddressSaving(true);
    try {
      if (editingAddressId !== null) {
        await updateMyAddress(editingAddressId, payload);
      } else {
        await createMyAddress(payload);
      }
      const fresh = await getMyAddresses();
      setAddresses(Array.isArray(fresh) ? fresh : []);
      setShowAddressForm(false);
      setEditingAddressId(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/dang-nhap");
        return;
      }
      setAddressError(
        err instanceof ApiError
          ? err.detail
          : "Không thể lưu địa chỉ giao hàng. Vui lòng thử lại."
      );
    } finally {
      setAddressSaving(false);
    }
  };

  const handleDeleteAddress = async (id: number) => {
    setDeletingAddressId(id);
    setAddressError(null);
    try {
      await deleteMyAddress(id);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/dang-nhap");
        return;
      }
      setAddressError(
        err instanceof ApiError
          ? err.detail
          : "Không thể xóa địa chỉ. Vui lòng thử lại."
      );
    } finally {
      setDeletingAddressId(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await logoutCustomer();
    router.push("/");
    router.refresh();
  };

  if (loading) {
    return (
      <div
        aria-busy="true"
        className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6 md:py-12 lg:px-8"
      >
        <div className="h-8 w-56 animate-pulse rounded-lg bg-[var(--bg-surface-muted)]" />
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded-xl bg-[var(--bg-surface-muted)] lg:col-span-5" />
          <div className="h-80 animate-pulse rounded-xl bg-[var(--bg-surface-muted)] lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-[var(--container-max)] px-4 py-12 sm:px-6 lg:px-8">
        <div
          role="alert"
          className="mx-auto max-w-xl rounded-xl border border-[#DFA3A3] bg-[#FDF1F1] p-6 text-[#991B1B]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <h1 className="text-base font-semibold">
                Không thể tải trang tài khoản
              </h1>
              <p className="mt-1 text-sm">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAccount()}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-[#991B1B] bg-white px-4 text-sm font-medium text-[#991B1B] hover:bg-[#FDF1F1]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Thử lại</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6 md:py-12 lg:px-10 2xl:px-14">
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--text-secondary)]">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-[var(--brand-primary)]">
              Trang chủ
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="font-medium text-[var(--brand-primary)]">Tài khoản</li>
        </ol>
      </nav>

      {/* Header bar */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
            Tài khoản của tôi
          </p>
          <h1 className="font-editorial mt-1 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[30px]">
            {profile?.fullName || "Khách hàng"}
          </h1>
          {profile?.email && (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {profile.email}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/tai-khoan/don-hang"
            className="btn-line min-h-[42px] px-4 text-sm"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Lịch sử đơn hàng</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex h-[42px] items-center gap-2 rounded-lg border border-[#DFA3A3] bg-white px-4 text-sm font-medium text-[#991B1B] transition hover:bg-[#FDF1F1] disabled:opacity-60"
          >
            {loggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>

      <div className="mt-7 grid gap-8 lg:grid-cols-12">
        {/* Profile Editor */}
        <section
          aria-labelledby="profile-heading"
          className="rounded-xl border border-[var(--border-subtle)] bg-white p-5 shadow-[var(--shadow-xs)] sm:p-6 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <User
              className="h-5 w-5 text-[var(--brand-accent)]"
              aria-hidden="true"
            />
            <h2
              id="profile-heading"
              className="text-lg font-semibold text-[var(--brand-primary)]"
            >
              Thông tin cá nhân
            </h2>
          </div>

          {profileError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[#DFA3A3] bg-[#FDF1F1] p-3 text-sm text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSuccess && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[#86B89A] bg-[#ECF7F0] p-3 text-sm text-[#14532D]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="profile-email"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                value={profile?.email ?? ""}
                readOnly
                disabled
                className="mt-1.5 min-h-[44px] w-full cursor-not-allowed rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 text-sm text-[var(--text-secondary)]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-fullname"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Họ và tên
              </label>
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setProfileSuccess(null);
                  if (profileFieldErrors.fullName) {
                    setProfileFieldErrors((prev) => ({
                      ...prev,
                      fullName: undefined,
                    }));
                  }
                }}
                aria-invalid={Boolean(profileFieldErrors.fullName)}
                aria-describedby={
                  profileFieldErrors.fullName
                    ? "profile-fullname-error"
                    : undefined
                }
                className="mt-1.5 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              />
              {profileFieldErrors.fullName && (
                <p
                  id="profile-fullname-error"
                  className="mt-1 text-xs font-medium text-[#991B1B]"
                >
                  {profileFieldErrors.fullName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Số điện thoại
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setProfileSuccess(null);
                  if (profileFieldErrors.phone) {
                    setProfileFieldErrors((prev) => ({
                      ...prev,
                      phone: undefined,
                    }));
                  }
                }}
                aria-invalid={Boolean(profileFieldErrors.phone)}
                aria-describedby={
                  profileFieldErrors.phone ? "profile-phone-error" : undefined
                }
                placeholder="0901234567"
                className="mt-1.5 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-sm text-[var(--text-primary)]"
              />
              {profileFieldErrors.phone && (
                <p
                  id="profile-phone-error"
                  className="mt-1 text-xs font-medium text-[#991B1B]"
                >
                  {profileFieldErrors.phone}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {profileSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Lưu thay đổi</span>
            </button>
          </form>
        </section>

        {/* Address Book */}
        <section
          aria-labelledby="addresses-heading"
          className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin
                className="h-5 w-5 text-[var(--brand-accent)]"
                aria-hidden="true"
              />
              <h2
                id="addresses-heading"
                className="text-lg font-semibold text-[var(--brand-primary)]"
              >
                Sổ địa chỉ giao hàng
              </h2>
            </div>

            {!showAddressForm && (
              <button
                type="button"
                onClick={openCreateAddress}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--brand-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--brand-primary-hover)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Thêm địa chỉ</span>
              </button>
            )}
          </div>

          {addressError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[#DFA3A3] bg-[#FDF1F1] p-3 text-sm text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{addressError}</span>
            </div>
          )}

          {showAddressForm && (
            <form
              onSubmit={handleSaveAddress}
              noValidate
              className="mt-5 space-y-4 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 sm:p-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[var(--brand-primary)]">
                  {editingAddressId !== null
                    ? "Cập nhật địa chỉ"
                    : "Thêm địa chỉ giao hàng mới"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddressForm(false)}
                  aria-label="Đóng biểu mẫu địa chỉ"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="addr-recipient"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Người nhận
                  </label>
                  <input
                    id="addr-recipient"
                    type="text"
                    value={addressForm.recipientName}
                    onChange={(e) =>
                      setAddressForm((p) => ({
                        ...p,
                        recipientName: e.target.value,
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
                  />
                  {addressFieldErrors.recipientName && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]">
                      {addressFieldErrors.recipientName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="addr-phone"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Số điện thoại
                  </label>
                  <input
                    id="addr-phone"
                    type="tel"
                    value={addressForm.phone}
                    onChange={(e) =>
                      setAddressForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
                  />
                  {addressFieldErrors.phone && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]">
                      {addressFieldErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="addr-province"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Tỉnh / Thành phố
                  </label>
                  <input
                    id="addr-province"
                    type="text"
                    value={addressForm.province}
                    onChange={(e) =>
                      setAddressForm((p) => ({
                        ...p,
                        province: e.target.value,
                      }))
                    }
                    placeholder="TP. Hồ Chí Minh"
                    className="mt-1 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
                  />
                  {addressFieldErrors.province && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]">
                      {addressFieldErrors.province}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="addr-district"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Quận / Huyện
                  </label>
                  <input
                    id="addr-district"
                    type="text"
                    value={addressForm.district}
                    onChange={(e) =>
                      setAddressForm((p) => ({
                        ...p,
                        district: e.target.value,
                      }))
                    }
                    placeholder="Quận 7"
                    className="mt-1 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
                  />
                  {addressFieldErrors.district && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]">
                      {addressFieldErrors.district}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="addr-ward"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Phường / Xã
                  </label>
                  <input
                    id="addr-ward"
                    type="text"
                    value={addressForm.ward}
                    onChange={(e) =>
                      setAddressForm((p) => ({ ...p, ward: e.target.value }))
                    }
                    placeholder="Phường Tân Phong"
                    className="mt-1 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
                  />
                  {addressFieldErrors.ward && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]">
                      {addressFieldErrors.ward}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="addr-street"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Số nhà, tên đường
                  </label>
                  <input
                    id="addr-street"
                    type="text"
                    value={addressForm.streetAddress}
                    onChange={(e) =>
                      setAddressForm((p) => ({
                        ...p,
                        streetAddress: e.target.value,
                      }))
                    }
                    placeholder="123 Nguyễn Văn Linh"
                    className="mt-1 min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm"
                  />
                  {addressFieldErrors.streetAddress && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]">
                      {addressFieldErrors.streetAddress}
                    </p>
                  )}
                </div>
              </div>

              <label
                htmlFor="addr-default"
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-[var(--text-primary)]"
              >
                <input
                  id="addr-default"
                  type="checkbox"
                  checked={addressForm.isDefault}
                  onChange={(e) =>
                    setAddressForm((p) => ({
                      ...p,
                      isDefault: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                <span>Đặt làm địa chỉ mặc định</span>
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={addressSaving}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                >
                  {addressSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {editingAddressId !== null
                      ? "Cập nhật địa chỉ"
                      : "Lưu địa chỉ"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddressForm(false)}
                  className="inline-flex min-h-[44px] items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          {/* Address list */}
          {addresses.length === 0 ? (
            <div className="mt-5 rounded-[var(--radius-sm)] border border-dashed border-[var(--border-subtle)] p-8 text-center">
              <MapPin
                className="mx-auto h-8 w-8 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-medium text-[var(--brand-primary)]">
                Chưa có địa chỉ giao hàng nào
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Thêm địa chỉ để đặt hàng và giao nệm tận phòng nhanh chóng hơn.
              </p>
            </div>
          ) : (
            <ul className="mt-5 space-y-3">
              {addresses.map((addr) => (
                <li
                  key={addr.id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4"
                >
                  <div className="space-y-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--brand-primary)]">
                        {addr.recipientName}
                      </span>
                      <span className="text-[var(--text-secondary)]">•</span>
                      <span className="text-[var(--text-primary)]">
                        {addr.phone}
                      </span>
                      {addr.isDefault && (
                        <span className="rounded-[var(--radius-sm)] border border-[#86B89A] bg-[#ECF7F0] px-2 py-0.5 text-xs font-medium text-[#14532D]">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <p className="text-[var(--text-secondary)]">
                      {[
                        addr.streetAddress,
                        addr.ward,
                        addr.district,
                        addr.province,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditAddress(addr)}
                      aria-label={`Chỉnh sửa địa chỉ của ${addr.recipientName}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--brand-primary)] hover:bg-[var(--bg-surface-muted)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sửa</span>
                    </button>

                    <button
                      type="button"
                      disabled={deletingAddressId === addr.id}
                      onClick={() => void handleDeleteAddress(addr.id)}
                      aria-label={`Xóa địa chỉ của ${addr.recipientName}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[#DFA3A3] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[#991B1B] hover:bg-[#FDF1F1] disabled:opacity-50"
                    >
                      {deletingAddressId === addr.id ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Xóa</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
