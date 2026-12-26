"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import ImageUploader from "@/components/media/ImageUploader";
import { opsApi } from "@/lib/ops-api";
import { Card, Notice, btnPrimary, errText } from "@/components/ui/kit";

const LAYERS: { key: string; label: string }[] = [
  { key: "room", label: "Phòng ngủ (nền)" },
  { key: "sheet", label: "Ga trải giường" },
  { key: "blanket", label: "Chăn" },
  { key: "pillow", label: "Gối" },
  { key: "pillowcase", label: "Vỏ gối" },
  { key: "bolster", label: "Gối ôm" },
];

function parse(raw: string | undefined): Record<string, string> {
  try {
    const v = JSON.parse(raw || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Images for the homepage "bed story" scroll section (setting "home.bedstory"). Empty slots keep the drawn picture. */
export default function BedStoryEditor({ initial }: { initial: string | undefined }) {
  const [imgs, setImgs] = useState<Record<string, string>>(() => parse(initial));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setImgs(parse(initial)), [initial]);

  async function save() {
    setSaving(true);
    try {
      const saved = await opsApi.saveSettings({ "home.bedstory": JSON.stringify(imgs) });
      setImgs(parse(saved["home.bedstory"]));
      setMsg({ ok: true, text: "Đã lưu ảnh câu chuyện giường." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Ảnh câu chuyện giường (trang chủ)">
      <p className="mb-3 text-sm text-[var(--text-secondary)]">Ảnh PNG nền trong suốt cho từng lớp. Ô để trống sẽ dùng hình vẽ sẵn.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LAYERS.map((l) => (
          <div key={l.key} className="rounded-lg p-3 ring-1 ring-[var(--border-subtle)]">
            <div className="mb-2 flex items-center justify-between text-sm font-medium">
              {l.label}
              {imgs[l.key] && (
                <button type="button" aria-label={`Bỏ ảnh ${l.label}`} className="rounded p-1 text-[var(--text-secondary)] hover:text-red-700"
                  onClick={() => setImgs((m) => { const n = { ...m }; delete n[l.key]; return n; })}><X className="h-4 w-4" /></button>
              )}
            </div>
            {imgs[l.key] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imgs[l.key]} alt={l.label} className="h-28 w-full rounded bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:16px_16px] object-contain" />
            ) : (
              <ImageUploader folder="banners" multiple={false} compact label="Chọn ảnh PNG" onUploaded={(files) => files[0] && setImgs((m) => ({ ...m, [l.key]: files[0].url }))} />
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" className={btnPrimary} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu..." : "Lưu ảnh"}</button>
        <Notice msg={msg} />
      </div>
    </Card>
  );
}
