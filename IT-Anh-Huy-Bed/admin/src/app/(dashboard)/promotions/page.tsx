"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Pause, Play, Plus, Search, Trash2 } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { PROMO_KIND_LABELS, opsApi, promoKind, type PromoKind, type Promotion } from "@/lib/ops-api";
import { STATUS_META, promoStatus, promoValueText, type Status } from "@/components/promotions/promo-utils";
import { Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const KINDS: PromoKind[] = ["ORDER", "PRODUCT", "BXGY", "SHIP"];

export default function PromotionsPage() {
  const router = useRouter();
  const [list, setList] = useState<Promotion[] | null>(null);
  const [mode, setMode] = useState<"CODE" | "AUTO">("CODE");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | Status>("");
  const [kind, setKind] = useState<"" | PromoKind>("");
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setList(await opsApi.promotions());
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được khuyến mại.") });
      setList([]);
    }
  }, []);
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("mode");
    if (m === "AUTO" || m === "CODE") setMode(m);
    void load();
  }, [load]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (list ?? []).filter((p) =>
      p.applyMode === mode &&
      (!kind || promoKind(p.promoType) === kind) &&
      (!status || promoStatus(p) === status) &&
      (!term || p.name.toLowerCase().includes(term) || (p.code ?? "").toLowerCase().includes(term)));
  }, [list, mode, q, status, kind]);

  const counts = useMemo(() => ({
    CODE: (list ?? []).filter((p) => p.applyMode === "CODE").length,
    AUTO: (list ?? []).filter((p) => p.applyMode === "AUTO").length,
  }), [list]);

  async function toggle(p: Promotion) {
    setMsg(null);
    try {
      await opsApi.setPromotionActive(p.id, !p.active);
      setMsg({ ok: true, text: p.active ? `Đã tạm ngừng "${p.name}".` : `Đã kích hoạt lại "${p.name}".` });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không đổi được trạng thái.") });
    }
  }

  async function remove(p: Promotion) {
    if (!window.confirm(`Xóa khuyến mại "${p.name}"? Đơn cũ vẫn giữ số tiền đã giảm.`)) return;
    setMsg(null);
    try {
      await opsApi.deletePromotion(p.id);
      setMsg({ ok: true, text: "Đã xóa khuyến mại." });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không xóa được.") });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Khuyến mại"
        subtitle="Mã khuyến mại khách nhập khi mua; chương trình khuyến mại tự áp dụng khi đơn đủ điều kiện."
        actions={
          <div className="relative" ref={menuRef}>
            <button className={btnPrimary} onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-haspopup="menu">
              <Plus className="h-4 w-4" /> Tạo khuyến mại <ChevronDown className="h-4 w-4" />
            </button>
            {menu && (
              <div role="menu" className="absolute right-0 z-20 mt-1 w-64 rounded-md border border-[var(--border-subtle)] bg-white py-1 shadow-lg">
                {KINDS.map((k) => (
                  <Link key={k} role="menuitem" href={`/promotions/new?kind=${k}&mode=${mode}`}
                    className="block px-3 py-2 text-sm hover:bg-[var(--bg-page)]">
                    {PROMO_KIND_LABELS[k]}
                  </Link>
                ))}
              </div>
            )}
          </div>
        }
      />
      <Notice msg={msg} />

      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex gap-1 border-b border-[var(--border-subtle)] px-3" role="tablist">
          {(["CODE", "AUTO"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`-mb-px border-b-2 px-3 py-3 text-sm font-medium ${mode === m ? "border-[var(--brand-primary)] text-[var(--brand-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
              {m === "CODE" ? "Mã khuyến mại" : "Chương trình khuyến mại"} <span className="ml-1 text-xs opacity-70">{counts[m]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <label className="relative min-w-60 flex-1">
            <span className="sr-only">Tìm khuyến mại</span>
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input className={`${inputCls} pl-8`} placeholder={mode === "CODE" ? "Tìm theo mã hoặc tên" : "Tìm theo tên chương trình"} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <select aria-label="Loại khuyến mại" className={`${inputCls} w-auto!`} value={kind} onChange={(e) => setKind(e.target.value as PromoKind | "")}>
            <option value="">Tất cả loại</option>
            {KINDS.map((k) => <option key={k} value={k}>{PROMO_KIND_LABELS[k]}</option>)}
          </select>
          <select aria-label="Trạng thái" className={`${inputCls} w-auto!`} value={status} onChange={(e) => setStatus(e.target.value as Status | "")}>
            <option value="">Tất cả trạng thái</option>
            {(Object.keys(STATUS_META) as Status[]).map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
        </div>
        {list === null ? (
          <div className="p-6"><Loading /></div>
        ) : rows.length === 0 ? (
          <div className="px-4 pb-10 pt-6 text-center text-sm text-[var(--text-secondary)]">
            {list.some((p) => p.applyMode === mode) ? "Không có khuyến mại khớp bộ lọc." : mode === "CODE" ? "Chưa có mã khuyến mại nào." : "Chưa có chương trình khuyến mại nào."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={thCls}>{mode === "CODE" ? "Mã / Tên" : "Tên chương trình"}</th>
                  <th className={thCls}>Loại</th>
                  <th className={thCls}>Giá trị</th>
                  <th className={thCls}>Đã dùng</th>
                  <th className={thCls}>Thời gian</th>
                  <th className={thCls}>Trạng thái</th>
                  <th className={thCls}><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const st = STATUS_META[promoStatus(p)];
                  return (
                    <tr key={p.id} className="cursor-pointer hover:bg-[var(--bg-page)]" onClick={() => router.push(`/promotions/${p.id}`)}>
                      <td className={tdCls}>
                        {p.code && <div className="font-mono font-semibold text-[var(--brand-primary)]">{p.code}</div>}
                        <div className={p.code ? "text-xs text-[var(--text-secondary)]" : "font-medium"}>{p.name}</div>
                      </td>
                      <td className={tdCls}>{PROMO_KIND_LABELS[promoKind(p.promoType)]}</td>
                      <td className={tdCls}>{promoValueText(p)}</td>
                      <td className={`${tdCls} tabular-nums`}>{p.usedCount}{p.usageLimit != null ? ` / ${p.usageLimit}` : ""}</td>
                      <td className={`${tdCls} text-xs`}>
                        <div>Từ {p.startsAt ? formatDateTime(p.startsAt) : "ngay khi tạo"}</div>
                        <div className="text-[var(--text-secondary)]">{p.endsAt ? `Đến ${formatDateTime(p.endsAt)}` : "Không có ngày kết thúc"}</div>
                      </td>
                      <td className={tdCls}><span className={`inline-block rounded border px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span></td>
                      <td className={`${tdCls} whitespace-nowrap text-right`} onClick={(e) => e.stopPropagation()}>
                        <button className={`${btnGhost} h-8 px-2`} title={p.active ? "Tạm ngừng" : "Kích hoạt"} aria-label={p.active ? "Tạm ngừng" : "Kích hoạt"} onClick={() => void toggle(p)}>
                          {p.active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </button>
                        <button className={`${btnGhost} ml-1 h-8 px-2 text-red-600`} title="Xóa" aria-label="Xóa" onClick={() => void remove(p)}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
