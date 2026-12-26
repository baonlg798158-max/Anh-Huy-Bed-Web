"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import ImageUploader from "@/components/media/ImageUploader";
import { opsApi } from "@/lib/ops-api";
import { Card, Field, Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

interface Banner {
  imageUrl: string;
  title: string;
  subtitle: string;
  link: string;
}
const MAX = 6;

function parse(raw: string | undefined): Banner[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Homepage hero banners (setting "home.banners"). The backend validates and strips unknown fields. */
export default function BannerEditor({ initial }: { initial: string | undefined }) {
  const [items, setItems] = useState<Banner[]>(() => parse(initial));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setItems(parse(initial)), [initial]);

  const update = (i: number, patch: Partial<Banner>) => setItems((list) => list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i: number, d: number) =>
    setItems((list) => {
      const next = [...list];
      const [x] = next.splice(i, 1);
      next.splice(i + d, 0, x);
      return next;
    });

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const saved = await opsApi.saveSettings({ "home.banners": JSON.stringify(items) });
      setItems(parse(saved["home.banners"]));
      setMsg({ ok: true, text: "Đã lưu banner trang chủ." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được banner.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={`Banner trang chủ (${items.length}/${MAX})`}>
      <p className="mb-3 text-sm text-[var(--text-secondary)]">Ảnh ngang, nên 1920×900 trở lên. Banner đầu tiên là ảnh lớn nhất ở đầu trang.</p>
      <div className="space-y-3">
        {items.map((b, i) => (
          <div key={i} className="grid gap-3 rounded border border-[var(--border-subtle)] p-3 md:grid-cols-[200px_1fr_auto]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.imageUrl} alt="" className="aspect-[16/9] w-full rounded object-cover" />
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Tiêu đề"><input className={inputCls} value={b.title} maxLength={120} onChange={(e) => update(i, { title: e.target.value })} /></Field>
              <Field label="Link khi bấm" hint="Ví dụ: /san-pham?category=nem"><input className={inputCls} value={b.link} onChange={(e) => update(i, { link: e.target.value })} /></Field>
              <Field label="Dòng phụ" className="sm:col-span-2"><input className={inputCls} value={b.subtitle} maxLength={200} onChange={(e) => update(i, { subtitle: e.target.value })} /></Field>
            </div>
            <div className="flex gap-1 md:flex-col">
              <button type="button" className={btnGhost} aria-label="Lên" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
              <button type="button" className={btnGhost} aria-label="Xuống" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
              <button type="button" className={btnGhost} aria-label="Xóa banner" onClick={() => setItems((l) => l.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-[var(--status-danger)]" /></button>
            </div>
          </div>
        ))}
        {items.length < MAX && (
          <ImageUploader
            folder="banners"
            label="Kéo thả ảnh banner vào đây"
            onUploaded={(files) =>
              setItems((l) => [...l, ...files.map((f) => ({ imageUrl: f.url, title: "", subtitle: "", link: "" }))].slice(0, MAX))
            }
          />
        )}
      </div>
      <div className="mt-4 space-y-3">
        <Notice msg={msg} />
        <button type="button" className={btnPrimary} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu..." : "Lưu banner"}</button>
      </div>
    </Card>
  );
}
