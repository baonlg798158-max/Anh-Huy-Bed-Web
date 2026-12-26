"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Notice, errText, inputCls } from "@/components/ui/kit";
import { formatVnd } from "@/lib/format";
import { dashboardApi, type GroupRule } from "@/lib/dashboard-api";

/** Automatic groups: a customer joins when completed spend and/or completed orders reach the limits. */
export default function GroupRulesPanel({ onFilter, onChanged }: { onFilter: (groupId: number) => void; onChanged?: () => void }) {
  const [rules, setRules] = useState<GroupRule[] | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const [spent, setSpent] = useState("");
  const [orders, setOrders] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setRules(await dashboardApi.groupRules()); } catch (e) { setMsg({ ok: false, text: errText(e, "Không tải được nhóm.") }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  function start(g: GroupRule) {
    setEdit(g.id);
    setSpent(g.minSpentVnd ? String(g.minSpentVnd) : "");
    setOrders(g.minOrders ? String(g.minOrders) : "");
    setMsg(null);
  }

  async function save(g: GroupRule) {
    setBusy(true);
    try {
      const s = spent.replace(/\D/g, "");
      const o = orders.replace(/\D/g, "");
      setRules(await dashboardApi.setRule(g.id, { minSpentVnd: s ? Number(s) : null, minOrders: o ? Number(o) : null }));
      setEdit(null);
      setMsg({ ok: true, text: s || o ? `Nhóm “${g.name}” đã chuyển sang tự động và cập nhật thành viên.` : `Nhóm “${g.name}” trở lại thêm tay.` });
      onChanged?.();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được điều kiện.") });
    } finally {
      setBusy(false);
    }
  }

  async function recompute() {
    setBusy(true);
    try {
      await dashboardApi.recompute();
      await load();
      setMsg({ ok: true, text: "Đã cập nhật lại thành viên các nhóm tự động." });
      onChanged?.();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không cập nhật được.") });
    } finally {
      setBusy(false);
    }
  }

  if (!rules) return <Notice msg={msg} />;
  return (
    <div className="mt-5 space-y-3 border-t border-[var(--border-subtle)] pt-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--text-secondary)]">Nhóm tự động: khách vào nhóm khi tổng đã mua hoặc số đơn hoàn thành đạt mức.</p>
        <button type="button" onClick={() => void recompute()} disabled={busy} className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium hover:bg-slate-50">
          <RefreshCw className="h-3 w-3" aria-hidden="true" /> Cập nhật nhóm
        </button>
      </div>
      <Notice msg={msg} />
      <ul className="divide-y divide-[var(--border-subtle)]">
        {rules.map((g) => (
          <li key={g.id} className="py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-[var(--text-primary)]">{g.name} <span className="font-mono text-[11px] text-[var(--text-secondary)]">{g.code}</span></p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {g.groupType === "AUTO"
                    ? `Tự động: ${[g.minSpentVnd ? `mua từ ${formatVnd(g.minSpentVnd)}` : null, g.minOrders ? `từ ${g.minOrders} đơn` : null].filter(Boolean).join(" và ")}`
                    : "Thêm tay"} · {g.memberCount} khách
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => onFilter(g.id)} className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium hover:bg-slate-50">Lọc</button>
                <button type="button" onClick={() => (edit === g.id ? setEdit(null) : start(g))} className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium hover:bg-slate-50">Điều kiện</button>
              </div>
            </div>
            {edit === g.id && (
              <div className="mt-2 space-y-2 rounded bg-slate-50 p-2">
                <label className="block"><span className="text-[11px]">Tổng đã mua từ (đ)</span>
                  <input className={inputCls} inputMode="numeric" value={spent} onChange={(e) => setSpent(e.target.value)} placeholder="Ví dụ 20000000" /></label>
                <label className="block"><span className="text-[11px]">Số đơn hoàn thành từ</span>
                  <input className={inputCls} inputMode="numeric" value={orders} onChange={(e) => setOrders(e.target.value)} placeholder="Ví dụ 3" /></label>
                <p className="text-[11px] text-[var(--text-secondary)]">Điền cả hai thì khách phải đạt cả hai. Để trống cả hai để quay về thêm tay.</p>
                <button type="button" disabled={busy} onClick={() => void save(g)} className="h-8 w-full rounded bg-[var(--brand-primary)] text-xs font-medium text-white disabled:opacity-60">Lưu điều kiện</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
