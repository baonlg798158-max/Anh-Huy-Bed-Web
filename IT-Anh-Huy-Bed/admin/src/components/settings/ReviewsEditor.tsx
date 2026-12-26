"use client";

import { useEffect, useState } from "react";
import { Plus, Star, Trash2, X } from "lucide-react";
import ImageUploader from "@/components/media/ImageUploader";
import { opsApi } from "@/lib/ops-api";
import { Card, Field, Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

interface Review { name: string; place?: string; text: string; avatarUrl?: string; rating?: number }

function parse(raw: string | undefined): Review[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Customer reviews shown at the end of the homepage (setting "home.reviews"). Empty list hides the section. */
export default function ReviewsEditor({ initial }: { initial: string | undefined }) {
  const [rows, setRows] = useState<Review[]>(() => parse(initial));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setRows(parse(initial)), [initial]);

  const set = (i: number, patch: Partial<Review>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function save() {
    setSaving(true);
    try {
      const saved = await opsApi.saveSettings({ "home.reviews": JSON.stringify(rows) });
      setRows(parse(saved["home.reviews"]));
      setMsg({ ok: true, text: "Đã lưu đánh giá khách hàng." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Đánh giá khách hàng (trang chủ)">
      <p className="mb-3 text-sm text-[var(--text-secondary)]">Tối đa 12 đánh giá, hiện ở cuối trang chủ. Để trống danh sách thì trang chủ không hiện mục này.</p>
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="grid gap-3 rounded-lg p-3 ring-1 ring-[var(--border-subtle)] md:grid-cols-[112px_1fr]">
            <div>
              {r.avatarUrl ? (
                <div className="relative w-fit">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.avatarUrl} alt={r.name || "Ảnh khách"} className="h-24 w-24 rounded-full object-cover" />
                  <button type="button" aria-label="Bỏ ảnh" className="absolute -right-1 -top-1 rounded-full bg-white p-1 shadow" onClick={() => set(i, { avatarUrl: undefined })}><X className="h-3.5 w-3.5" /></button>
                </div>
              ) : (
                <ImageUploader folder="banners" multiple={false} compact label="Ảnh khách" onUploaded={(f) => f[0] && set(i, { avatarUrl: f[0].url })} />
              )}
            </div>
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
                <Field label="Tên khách *"><input className={inputCls} maxLength={80} value={r.name} onChange={(e) => set(i, { name: e.target.value })} /></Field>
                <Field label="Nơi ở"><input className={inputCls} maxLength={80} placeholder="Thủ Đức, TP.HCM" value={r.place ?? ""} onChange={(e) => set(i, { place: e.target.value })} /></Field>
                <Field label="Số sao">
                  <div className="flex h-9 items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" aria-label={`${n} sao`} onClick={() => set(i, { rating: r.rating === n ? undefined : n })}>
                        <Star className={`h-5 w-5 ${(r.rating ?? 0) >= n ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
                      </button>
                    ))}
                  </div>
                </Field>
                <div className="flex items-end">
                  <button type="button" className={btnGhost} aria-label="Xóa đánh giá" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <Field label={`Nội dung * (${r.text.length}/400)`}>
                <textarea className={inputCls} rows={3} maxLength={400} value={r.text} onChange={(e) => set(i, { text: e.target.value })} />
              </Field>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={btnGhost} disabled={rows.length >= 12} onClick={() => setRows((x) => [...x, { name: "", text: "" }])}><Plus className="h-4 w-4" /> Thêm đánh giá</button>
        <button type="button" className={btnPrimary} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu..." : "Lưu đánh giá"}</button>
        <Notice msg={msg} />
      </div>
    </Card>
  );
}
