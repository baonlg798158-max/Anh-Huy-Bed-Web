"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import ImageUploader from "@/components/media/ImageUploader";
import { adminApi } from "@/lib/admin-api";
import type { AdminProductDetailDto } from "@/lib/types";
import { opsApi } from "@/lib/ops-api";
import { Card, Field, Notice, btnGhost, btnPrimary, errText, inputCls } from "@/components/ui/kit";

interface Pin {
  productSlug: string;
  x: number;
  y: number;
}
interface Look {
  imageUrl: string;
  title: string;
  subtitle: string;
  items: Pin[];
}
const MAX_LOOKS = 8;
const MAX_PINS = 8;

function parse(raw: string | undefined): Look[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.slice(0, MAX_LOOKS).map((l) => ({ ...l, items: Array.isArray(l.items) ? l.items : [] })) : [];
  } catch {
    return [];
  }
}

/**
 * "Phối cảnh phòng ngủ" (shop the look): a styled bedroom photo with numbered pins, each linked to a product.
 * Click the photo to place the selected product's pin, drag a pin to move it. Saved as setting "home.looks".
 */
export default function LooksEditor({ initial }: { initial: string | undefined }) {
  const [looks, setLooks] = useState<Look[]>(() => parse(initial));
  const [active, setActive] = useState(0);
  const [names, setNames] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<AdminProductDetailDto[]>([]);
  const [pending, setPending] = useState<string | null>(null); // product slug waiting for a click on the photo
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const imgBox = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);

  useEffect(() => setLooks(parse(initial)), [initial]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return setHits([]);
    const t = setTimeout(() => {
      adminApi.listProducts({ q: term, status: "ACTIVE", size: 8 }).then((p) => setHits(p.items)).catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const look = looks[active];
  const setLook = (patch: Partial<Look>) => setLooks((l) => l.map((x, i) => (i === active ? { ...x, ...patch } : x)));

  function pct(e: { clientX: number; clientY: number }) {
    const r = imgBox.current!.getBoundingClientRect();
    const clamp = (v: number) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
    return { x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) };
  }

  function onPhotoClick(e: React.MouseEvent) {
    if (!look || !pending) return;
    if (look.items.length >= MAX_PINS) return setMsg({ ok: false, text: `Mỗi phối cảnh tối đa ${MAX_PINS} sản phẩm.` });
    setLook({ items: [...look.items, { productSlug: pending, ...pct(e) }] });
    setPending(null);
  }

  function onPinMove(e: ReactPointerEvent) {
    if (dragging.current == null || !look) return;
    const idx = dragging.current;
    const pos = pct(e);
    setLook({ items: look.items.map((p, i) => (i === idx ? { ...p, ...pos } : p)) });
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const saved = await opsApi.saveSettings({ "home.looks": JSON.stringify(looks) });
      const next = parse(saved["home.looks"]);
      const dropped = looks.reduce((n, l) => n + l.items.length, 0) - next.reduce((n, l) => n + l.items.length, 0);
      setLooks(next);
      setMsg({ ok: true, text: dropped > 0 ? `Đã lưu. ${dropped} điểm bị bỏ vì sản phẩm chưa ở trạng thái Đang bán.` : "Đã lưu phối cảnh." });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được phối cảnh.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={`Phối cảnh phòng ngủ (${looks.length}/${MAX_LOOKS})`}>
      <p className="mb-3 text-sm text-[var(--text-secondary)]">
        Ảnh phòng ngủ đã bày sẵn nệm, chăn, gối. Khách bấm vào từng điểm để xem và mua cả bộ. Chỉ sản phẩm đang bán mới hiện.
      </p>

      <div className="mb-3 flex flex-wrap gap-2">
        {looks.map((l, i) => (
          <button key={i} type="button" onClick={() => { setActive(i); setPending(null); }}
            className={`overflow-hidden rounded border-2 ${i === active ? "border-[var(--brand-primary)]" : "border-transparent"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.imageUrl} alt={l.title || `Phối cảnh ${i + 1}`} className="h-14 w-20 object-cover" />
          </button>
        ))}
        {looks.length < MAX_LOOKS && (
          <div className="w-64">
            <ImageUploader folder="looks" multiple={false} compact label="+ Thêm ảnh phòng ngủ"
              onUploaded={(files) => {
                if (!files[0]) return;
                setLooks((l) => [...l, { imageUrl: files[0].url, title: "", subtitle: "", items: [] }]);
                setActive(looks.length);
              }} />
          </div>
        )}
      </div>

      {look && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div
            ref={imgBox}
            className={`relative select-none overflow-hidden rounded ${pending ? "cursor-crosshair ring-2 ring-[var(--brand-primary)]" : ""}`}
            onClick={onPhotoClick}
            onPointerMove={onPinMove}
            onPointerUp={() => (dragging.current = null)}
            onPointerLeave={() => (dragging.current = null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={look.imageUrl} alt="" draggable={false} className="block w-full" />
            {look.items.map((p, i) => (
              <button key={i} type="button" title={names[p.productSlug] ?? p.productSlug}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => { e.stopPropagation(); dragging.current = i; }}
                className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-move items-center justify-center rounded-full border-2 border-white bg-[var(--brand-primary)] text-xs font-bold text-white shadow-lg"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                {i + 1}
              </button>
            ))}
            {pending && (
              <div className="absolute inset-x-0 top-0 bg-black/60 px-3 py-1.5 text-center text-xs text-white">
                Bấm vào ảnh tại chỗ đặt sản phẩm &quot;{names[pending] ?? pending}&quot;
              </div>
            )}
          </div>

          <div className="space-y-3">
            <Field label="Tiêu đề"><input className={inputCls} value={look.title} maxLength={120} onChange={(e) => setLook({ title: e.target.value })} placeholder="Phòng ngủ Bắc Âu" /></Field>
            <Field label="Dòng phụ"><input className={inputCls} value={look.subtitle} maxLength={200} onChange={(e) => setLook({ subtitle: e.target.value })} /></Field>

            <div>
              <span className="mb-1 block text-xs font-medium">Gắn sản phẩm ({look.items.length}/{MAX_PINS})</span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <input className={`${inputCls} pl-9`} placeholder="Tìm sản phẩm đang bán" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm sản phẩm để gắn" />
                {hits.length > 0 && (
                  <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded border border-[var(--border-subtle)] bg-white shadow-lg">
                    {hits.map((h) => (
                      <li key={h.id}>
                        <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--bg-page)]"
                          onClick={() => { setNames((n) => ({ ...n, [h.slug]: h.name })); setPending(h.slug); setQ(""); setHits([]); }}>
                          <Plus className="h-3.5 w-3.5" /> {h.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <ol className="space-y-1.5 text-sm">
              {look.items.map((p, i) => (
                <li key={i} className="flex items-center justify-between gap-2 rounded border border-[var(--border-subtle)] px-2 py-1">
                  <span><span className="mr-2 font-bold text-[var(--brand-primary)]">{i + 1}</span>{names[p.productSlug] ?? p.productSlug}</span>
                  <button type="button" aria-label="Bỏ điểm" onClick={() => setLook({ items: look.items.filter((_, j) => j !== i) })}>
                    <Trash2 className="h-4 w-4 text-[var(--status-danger)]" />
                  </button>
                </li>
              ))}
            </ol>

            <button type="button" className={`${btnGhost} w-full text-[var(--status-danger)]`}
              onClick={() => { if (window.confirm("Xóa phối cảnh này?")) { setLooks((l) => l.filter((_, i) => i !== active)); setActive(0); } }}>
              <Trash2 className="h-4 w-4" /> Xóa phối cảnh này
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-3">
        <Notice msg={msg} />
        <button type="button" className={btnPrimary} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu..." : "Lưu phối cảnh"}</button>
      </div>
    </Card>
  );
}
