"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { opsApi, type AttributeType, type AttributeValue } from "@/lib/ops-api";
import BannerEditor from "@/components/settings/BannerEditor";
import ImageUploader from "@/components/media/ImageUploader";
import LooksEditor from "@/components/settings/LooksEditor";
import BedStoryEditor from "@/components/settings/BedStoryEditor";
import ReviewsEditor from "@/components/settings/ReviewsEditor";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

const SETTING_FIELDS: { key: string; label: string; hint?: string; multiline?: boolean }[] = [
  { key: "store.name", label: "Tên cửa hàng" },
  { key: "store.phone", label: "Hotline" },
  { key: "store.address", label: "Địa chỉ showroom" },
  { key: "store.tax_code", label: "Mã số thuế (in trên hóa đơn)" },
  { key: "notify.order_email", label: "Email nhận thông báo đơn mới", hint: "Có thể nhiều email, cách nhau bằng dấu phẩy." },
  { key: "inventory.low_stock_threshold", label: "Cảnh báo sắp hết hàng khi còn", hint: "Mặc định 2. Hàng vẫn bán được đến khi hết." },
  { key: "payment.bank_bin", label: "Mã ngân hàng (BIN, 6 số) để tạo QR chuyển khoản", hint: "VD: Vietcombank 970436, Techcombank 970407, MB 970422, ACB 970416, BIDV 970418, VietinBank 970415." },
  { key: "payment.bank_account", label: "Số tài khoản nhận tiền" },
  { key: "payment.bank_account_name", label: "Tên chủ tài khoản (in hoa, không dấu)" },
  { key: "payment.momo_phone", label: "Số điện thoại ví MoMo nhận tiền", hint: "Điền là web hiện thêm lựa chọn \"Ví MoMo\" khi đặt hàng. Để trống để tắt." },
  { key: "payment.momo_name", label: "Tên người nhận MoMo", hint: "Như tên hiện trong app MoMo, để khách đối chiếu." },
  { key: "payment.momo_qr_url", label: "Ảnh mã QR nhận tiền MoMo", hint: "Trong app MoMo: Quét mã → QR nhận tiền → Tải xuống, rồi tải ảnh lên bằng nút bên dưới." },
  { key: "cash.opening_cash", label: "Tồn quỹ tiền mặt ban đầu (đ)", hint: "Số tiền mặt đang có khi bắt đầu dùng sổ quỹ." },
  { key: "cash.opening_bank", label: "Số dư ngân hàng ban đầu (đ)" },
  { key: "warranty.policy_text", label: "Chính sách bảo hành (hiện trên website)", multiline: true },
];
const ATTR_TYPES: { type: AttributeType; label: string }[] = [
  { type: "SIZE", label: "Kích thước" },
  { type: "COLOR", label: "Màu sắc" },
  { type: "THICKNESS", label: "Độ dày" },
  { type: "MATERIAL", label: "Chất liệu" },
];

export default function GeneralSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string> | null>(null);
  const [attrs, setAttrs] = useState<AttributeValue[]>([]);
  const [newAttr, setNewAttr] = useState<Record<string, string>>({});
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([opsApi.settings(), opsApi.attributes()]);
      setSettings(s);
      setAttrs(a);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được cài đặt.") });
      setSettings({});
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function saveSettings() {
    if (!settings) return;
    try {
      const body = Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, settings[f.key] ?? ""]));
      setSettings(await opsApi.saveSettings(body));
      setMsg({ ok: true, text: "Đã lưu cài đặt cửa hàng." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được (cần quyền chủ cửa hàng).") });
    }
  }

  async function addAttr(type: AttributeType) {
    const value = (newAttr[type] ?? "").trim();
    if (!value) return;
    try {
      await opsApi.createAttribute({ attributeType: type, value, sortOrder: attrs.filter((a) => a.attributeType === type).length, active: true });
      setNewAttr({ ...newAttr, [type]: "" });
      setAttrs(await opsApi.attributes());
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không thêm được.") });
    }
  }

  // shortcut: saves on every picker change (a few requests while dragging), fine for an owner-only screen
  async function setHex(a: AttributeValue, colorHex: string) {
    setAttrs((list) => list.map((x) => (x.id === a.id ? { ...x, colorHex } : x)));
    try {
      await opsApi.updateAttribute(a.id, { attributeType: a.attributeType, value: a.value, colorHex, sortOrder: a.sortOrder, active: a.active });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được mã màu.") });
    }
  }

  async function removeAttr(a: AttributeValue) {
    if (!window.confirm(`Xóa "${a.value}"? Biến thể đã tạo vẫn giữ nguyên.`)) return;
    try {
      await opsApi.deleteAttribute(a.id);
      setAttrs(await opsApi.attributes());
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không xóa được.") });
    }
  }

  async function changePassword() {
    if (pw.next !== pw.again) return setMsg({ ok: false, text: "Mật khẩu mới nhập lại không khớp." });
    try {
      await opsApi.changePassword(pw.current, pw.next);
      setPw({ current: "", next: "", again: "" });
      setMsg({ ok: true, text: "Đã đổi mật khẩu." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đổi được mật khẩu.") });
    }
  }

  if (settings === null) return <Loading />;
  return (
    <main className="space-y-5">
      <PageHeader title="Cài đặt chung" subtitle="Thông tin cửa hàng, thuộc tính sản phẩm và mật khẩu của bạn." />
      <Notice msg={msg} />
      <Card title="Thông tin cửa hàng">
        <div className="grid gap-3 sm:grid-cols-2">
          {SETTING_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint} className={f.multiline ? "sm:col-span-2" : ""}>
              {f.multiline ? (
                <textarea className={`${inputCls} h-28 py-2`} value={settings[f.key] ?? ""} onChange={(e) => setSettings({ ...settings, [f.key]: e.target.value })} />
              ) : f.key === "payment.momo_qr_url" ? (
                <div className="flex items-start gap-3">
                  {settings[f.key] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={settings[f.key]} alt="QR MoMo" className="h-24 w-24 rounded border border-[var(--border)] object-contain" />
                  )}
                  <div className="flex-1 space-y-2">
                    <ImageUploader folder="payment" multiple={false} compact label="Tải ảnh QR MoMo"
                      onUploaded={(files) => { if (files[0]) setSettings({ ...settings, [f.key]: files[0].url }); }} />
                    {settings[f.key] && <button type="button" className={btnGhost} onClick={() => setSettings({ ...settings, [f.key]: "" })}>Bỏ ảnh</button>}
                  </div>
                </div>
              ) : (
                <input className={inputCls} value={settings[f.key] ?? ""} onChange={(e) => setSettings({ ...settings, [f.key]: e.target.value })} />
              )}
            </Field>
          ))}
        </div>
        <button type="button" className={`${btnPrimary} mt-4`} onClick={() => void saveSettings()}>Lưu cài đặt</button>
      </Card>

      <BannerEditor initial={settings["home.banners"]} />

      <LooksEditor initial={settings["home.looks"]} />

      <BedStoryEditor initial={settings["home.bedstory"]} />
      <ReviewsEditor initial={settings["home.reviews"]} />

      <Card title="Thuộc tính sản phẩm">
        <p className="mb-3 text-sm text-[var(--text-secondary)]">Các giá trị này hiện ra khi tạo biến thể hàng loạt trong trang sản phẩm. Với Màu sắc, bấm chấm tròn để chọn màu hiển thị trên website.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {ATTR_TYPES.map(({ type, label }) => (
            <div key={type} className="rounded border border-[var(--border-subtle)] p-3">
              <div className="mb-2 text-sm font-semibold">{label}</div>
              <div className="flex flex-wrap gap-1.5">
                {attrs.filter((a) => a.attributeType === type).map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white px-2.5 py-0.5 text-xs">
                    {type === "COLOR" ? (
                      <input type="color" aria-label={`Màu của ${a.value}`} title="Chọn mã màu hiển thị trên website"
                        className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
                        value={a.colorHex ?? "#cccccc"} onChange={(e) => void setHex(a, e.target.value)} />
                    ) : null}
                    {a.value}
                    <button type="button" aria-label={`Xóa ${a.value}`} onClick={() => void removeAttr(a)}><Trash2 className="h-3 w-3 text-[var(--status-danger)]" /></button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input className={`${inputCls} h-8 text-xs`} placeholder={`Thêm ${label.toLowerCase()}`} value={newAttr[type] ?? ""}
                  onChange={(e) => setNewAttr({ ...newAttr, [type]: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addAttr(type); } }} />
                <button type="button" className={`${btnGhost} h-8`} aria-label="Thêm" onClick={() => void addAttr(type)}><Plus className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Đổi mật khẩu">
        <div className="grid max-w-3xl gap-3 sm:grid-cols-3">
          <Field label="Mật khẩu hiện tại"><input type="password" autoComplete="current-password" className={inputCls} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="Mật khẩu mới" hint="Ít nhất 10 ký tự, có chữ và số."><input type="password" autoComplete="new-password" className={inputCls} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          <Field label="Nhập lại"><input type="password" autoComplete="new-password" className={inputCls} value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></Field>
        </div>
        <button type="button" className={`${btnPrimary} mt-4`} onClick={() => void changePassword()}>Đổi mật khẩu</button>
      </Card>
    </main>
  );
}
