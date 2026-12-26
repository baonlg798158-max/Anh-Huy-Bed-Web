"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { opsApi } from "@/lib/ops-api";
import {
  DEFAULT_TEMPLATES, LAYOUT_LABELS, SAMPLE_INVOICE, SAMPLE_SHIPPING, SIZE_LABELS, parseTemplates, printCss, storeFrom,
  type DocKind, type PaperSize, type PrintTemplate, type PrintTemplates,
} from "@/lib/print-templates";
import InvoiceDoc from "@/components/print/InvoiceDoc";
import ShippingDoc from "@/components/print/ShippingDoc";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

const KINDS: { kind: DocKind; label: string }[] = [
  { kind: "invoice", label: "Hóa đơn bán hàng" },
  { kind: "shipping", label: "Phiếu giao hàng" },
];
const TOGGLES: { key: keyof PrintTemplate; label: string; only?: DocKind }[] = [
  { key: "showLogo", label: "Logo" },
  { key: "showStoreInfo", label: "Tên, địa chỉ, hotline cửa hàng" },
  { key: "showBarcode", label: "Mã vạch mã đơn / vận đơn" },
  { key: "showItems", label: "Danh sách sản phẩm" },
  { key: "showSku", label: "Mã SKU dưới tên sản phẩm" },
  { key: "showPrices", label: "Đơn giá, thành tiền" },
  { key: "showCod", label: "Còn phải thu / Thu hộ COD" },
  { key: "showQr", label: "Mã QR chuyển khoản số còn phải thu", only: "invoice" },
  { key: "showVat", label: "Dòng VAT và mã số thuế", only: "invoice" },
  { key: "showNote", label: "Ghi chú đơn" },
  { key: "showSignatures", label: "Ô ký tên (khổ A4/A5)" },
];
const SIZES: PaperSize[] = ["A4", "A5", "K80", "K57"];

export default function PrintTemplatesPage() {
  const [settings, setSettings] = useState<Record<string, string> | null>(null);
  const [tpl, setTpl] = useState<PrintTemplates>(DEFAULT_TEMPLATES);
  const [kind, setKind] = useState<DocKind>("invoice");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    opsApi.settings()
      .then((s) => { setSettings(s); setTpl(parseTemplates(s["print.templates"])); })
      .catch((e) => { setMsg({ ok: false, text: errText(e, "Không tải được cài đặt.") }); setSettings({}); });
  }, []);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const id = setTimeout(() => window.print(), 50);
    return () => { clearTimeout(id); window.removeEventListener("afterprint", done); };
  }, [printing]);

  if (!settings) return <Loading />;
  const t = tpl[kind];
  const set = (patch: Partial<PrintTemplate>) => setTpl((p) => ({ ...p, [kind]: { ...p[kind], ...patch } }));
  const store = storeFrom(settings);

  async function save() {
    setSaving(true);
    try {
      const s = await opsApi.saveSettings({ "print.templates": JSON.stringify(tpl) });
      setSettings(s);
      setTpl(parseTemplates(s["print.templates"]));
      setMsg({ ok: true, text: "Đã lưu mẫu in. Các lần in sau sẽ dùng mẫu này." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được (cần quyền chủ cửa hàng).") });
    } finally { setSaving(false); }
  }

  const doc = kind === "invoice"
    ? <InvoiceDoc t={t} store={store} d={SAMPLE_INVOICE} />
    : <ShippingDoc t={t} store={store} d={SAMPLE_SHIPPING} />;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cấu hình mẫu in"
        subtitle="Chọn mẫu, khổ giấy và thông tin hiển thị cho hóa đơn bán hàng và phiếu giao hàng."
        actions={<>
          <button type="button" className={btnGhost} onClick={() => setPrinting(true)}><Printer className="h-4 w-4" /> In thử</button>
          <button type="button" className={btnPrimary} disabled={saving} onClick={save}>{saving ? "Đang lưu..." : "Lưu mẫu in"}</button>
        </>}
      />
      <Notice msg={msg} />

      <div className="flex gap-1 border-b border-[var(--border)]">
        {KINDS.map((k) => (
          <button key={k.kind} type="button" onClick={() => setKind(k.kind)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${kind === k.kind ? "border-[var(--brand-primary)] text-[var(--brand-primary)]" : "border-transparent text-[var(--text-secondary)]"}`}>
            {k.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <Card title="Mẫu in">
            <div className="grid gap-2">
              {([1, 2, 3] as const).map((n) => (
                <label key={n} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${t.layout === n ? "border-[var(--brand-primary)] bg-[var(--brand-primary)]/5" : "border-[var(--border)]"}`}>
                  <input type="radio" name="layout" className="mt-1" checked={t.layout === n} onChange={() => set({ layout: n, ...(n === 3 && !["K80", "K57"].includes(t.size) ? { size: "K80" as PaperSize } : {}) })} />
                  <span><span className="font-medium">{LAYOUT_LABELS[n].name}</span><span className="block text-[var(--text-secondary)]">{LAYOUT_LABELS[n].hint}</span></span>
                </label>
              ))}
            </div>
          </Card>
          <Card title="Khổ giấy">
            <div className="grid grid-cols-2 gap-2">
              {SIZES.map((s) => (
                <label key={s} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm ${t.size === s ? "border-[var(--brand-primary)] bg-[var(--brand-primary)]/5" : "border-[var(--border)]"}`}>
                  <input type="radio" name="size" checked={t.size === s} onChange={() => set({ size: s })} />
                  <span>{SIZE_LABELS[s]}</span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">Khổ K80/K57 dùng cho máy in nhiệt, tự in dạng gọn và bỏ ô ký tên.</p>
          </Card>
          <Card title="Nội dung">
            <div className="space-y-3">
              <Field label="Tiêu đề chứng từ"><input className={inputCls} maxLength={60} value={t.title} onChange={(e) => set({ title: e.target.value })} /></Field>
              <Field label="Logo (đường dẫn ảnh)" hint="Dán link ảnh http(s), ví dụ ảnh đã tải lên R2. Để trống nếu không dùng.">
                <input className={inputCls} maxLength={500} value={t.logoUrl} placeholder="https://..." onChange={(e) => set({ logoUrl: e.target.value.trim() })} />
              </Field>
              <Field label="Lời nhắn cuối phiếu"><textarea className={inputCls} rows={2} maxLength={300} value={t.footer} onChange={(e) => set({ footer: e.target.value })} /></Field>
              <div className="grid gap-1.5">
                {TOGGLES.filter((g) => !g.only || g.only === kind).map((g) => (
                  <label key={g.key} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={Boolean(t[g.key])} onChange={(e) => set({ [g.key]: e.target.checked } as Partial<PrintTemplate>)} />
                    {g.label}
                  </label>
                ))}
              </div>
              {kind === "invoice" && t.showQr && !(store.bankBin && store.bankAccount) && (
                <p className="text-xs text-amber-700">Chưa có tài khoản nhận tiền nên QR chưa hiện. Điền ở Cài đặt chung.</p>
              )}
              <button type="button" className={btnGhost} onClick={() => set(DEFAULT_TEMPLATES[kind])}>Khôi phục mặc định</button>
            </div>
          </Card>
        </div>

        <Card title={`Xem trước · ${LAYOUT_LABELS[t.layout].name} · ${t.size}`}>
          <div className="overflow-auto rounded-lg bg-gray-100 p-3">{doc}</div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">Dữ liệu mẫu. Thông tin cửa hàng lấy từ Cài đặt chung.</p>
        </Card>
      </div>

      {printing && (
        <div className="print-only">
          <style>{`${printCss(t.size)} @media screen { .print-only { display: none } } @media print { body * { visibility: hidden } .print-only, .print-only * { visibility: visible } .print-only { position: absolute; left: 0; top: 0 } }`}</style>
          {doc}
        </div>
      )}
    </div>
  );
}
