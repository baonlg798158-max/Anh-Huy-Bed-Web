"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Download, Minus, Plus } from "lucide-react";
import RangePicker from "@/components/finance/RangePicker";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";
import { formatDateTime, formatVnd } from "@/lib/format";
import { RANGE_PRESETS, downloadCsv, financeApi, isoDay, type FundTotals, type Ledger } from "@/lib/finance-api";
import { DatePicker } from "@/components/ux/DatePicker";

const FUND_LABEL: Record<string, string> = { CASH: "Tiền mặt", BANK: "Ngân hàng" };

export default function CashbookPage() {
  const [[from, to], setRange] = useState<[string, string]>(() => RANGE_PRESETS[2].range());
  const [fund, setFund] = useState("");
  const [data, setData] = useState<Ledger | null>(null);
  const [cats, setCats] = useState<{ IN: string[]; OUT: string[] }>({ IN: [], OUT: [] });
  const [form, setForm] = useState<{ direction: "IN" | "OUT"; fund: "CASH" | "BANK"; amount: string; category: string; counterparty: string; note: string; day: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setData(null);
    try {
      setData(await financeApi.ledger(from, to, fund || undefined));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được sổ quỹ.") });
    }
  }, [from, to, fund]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { financeApi.categories().then(setCats).catch(() => undefined); }, []);

  function open(direction: "IN" | "OUT") {
    setMsg(null);
    setForm({ direction, fund: "CASH", amount: "", category: (direction === "IN" ? cats.IN : cats.OUT)[0] ?? "", counterparty: "", note: "", day: isoDay(new Date()) });
  }

  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      const e = await financeApi.createEntry({
        direction: form.direction, fund: form.fund, amountVnd: Number(form.amount || 0), category: form.category,
        counterparty: form.counterparty.trim() || undefined, note: form.note.trim() || undefined, occurredOn: form.day,
      });
      setForm(null);
      setMsg({ ok: true, text: `Đã lập ${e.direction === "IN" ? "phiếu thu" : "phiếu chi"} ${e.code}.` });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được phiếu.") });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id: number, code: string) {
    setBusy(true);
    try {
      await financeApi.cancelEntry(id);
      setMsg({ ok: true, text: `Đã hủy phiếu ${code}.` });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không hủy được.") });
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    if (!data) return;
    downloadCsv(`so-quy_${from}_${to}.csv`, ["Thời gian", "Mã", "Loại", "Quỹ", "Nội dung", "Đối tượng", "Thu", "Chi", "Ghi chú"],
      data.entries.map((e) => [formatDateTime(e.occurredAt), e.code, e.direction === "IN" ? "Thu" : "Chi", FUND_LABEL[e.fund], e.category,
        e.counterparty, e.direction === "IN" ? e.amountVnd : null, e.direction === "OUT" ? e.amountVnd : null, e.note]));
  }

  return (
    <main className="space-y-5">
      <PageHeader title="Sổ quỹ" subtitle="Tiền thu đơn hàng, hoàn tiền và trả nhà cung cấp tự vào sổ. Các khoản khác lập phiếu thu/chi."
        actions={<>
          <button type="button" className={btnPrimary} onClick={() => open("IN")}><Plus className="h-4 w-4" aria-hidden="true" /> Lập phiếu thu</button>
          <button type="button" className={btnGhost} onClick={() => open("OUT")}><Minus className="h-4 w-4" aria-hidden="true" /> Lập phiếu chi</button>
        </>} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <RangePicker from={from} to={to} onChange={(f, t) => setRange([f, t])} />
        <div className="flex gap-2">
          <select aria-label="Lọc quỹ" className={`${inputCls} w-40`} value={fund} onChange={(e) => setFund(e.target.value)}>
            <option value="">Tất cả quỹ</option>
            <option value="CASH">Tiền mặt</option>
            <option value="BANK">Ngân hàng</option>
          </select>
          <button type="button" className={`${btnGhost} whitespace-nowrap`} onClick={exportCsv} disabled={!data}><Download className="h-4 w-4" aria-hidden="true" /> Xuất Excel</button>
        </div>
      </div>
      <Notice msg={msg} />
      {form && (
        <Card title={form.direction === "IN" ? "Phiếu thu" : "Phiếu chi"}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Số tiền *"><input inputMode="numeric" autoFocus className={inputCls} value={form.amount ? Number(form.amount).toLocaleString("vi-VN") : ""} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} /></Field>
            <Field label="Quỹ">
              <select className={inputCls} value={form.fund} onChange={(e) => setForm({ ...form, fund: e.target.value as "CASH" | "BANK" })}>
                <option value="CASH">Tiền mặt</option>
                <option value="BANK">Ngân hàng</option>
              </select>
            </Field>
            <Field label="Loại">
              <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {(form.direction === "IN" ? cats.IN : cats.OUT).map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={form.direction === "IN" ? "Người nộp" : "Người nhận"}><input className={inputCls} value={form.counterparty} onChange={(e) => setForm({ ...form, counterparty: e.target.value })} /></Field>
            <Field label="Ngày"><DatePicker className={inputCls} aria-label="Ngày" value={form.day} max={isoDay(new Date())} onChange={(v) => v && setForm({ ...form, day: v })} /></Field>
            <Field label="Ghi chú"><input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" className={btnPrimary} disabled={busy} onClick={() => void save()}>{busy ? "Đang lưu..." : "Lưu phiếu"}</button>
            <button type="button" className={btnGhost} onClick={() => setForm(null)}>Hủy</button>
          </div>
        </Card>
      )}
      {!data ? <Loading /> : (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <FundCard title="Tổng quỹ" t={data.all} strong />
            <FundCard title="Tiền mặt" t={data.cash} />
            <FundCard title="Ngân hàng" t={data.bank} />
          </div>
          <p className="text-xs text-[var(--text-secondary)]">Tồn quỹ đầu kỳ tính từ số dư ban đầu trong <Link href="/settings/general" className="underline">Cài đặt chung</Link> cộng mọi khoản trước ngày bắt đầu.</p>
          <Card title={`Giao dịch (${data.entries.length})`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px]">
                <thead className="border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className={thCls}>Thời gian</th>
                    <th className={thCls}>Mã chứng từ</th>
                    <th className={thCls}>Nội dung</th>
                    <th className={thCls}>Đối tượng</th>
                    <th className={thCls}>Quỹ</th>
                    <th className={`${thCls} text-right`}>Thu</th>
                    <th className={`${thCls} text-right`}>Chi</th>
                    <th className={thCls}></th>
                  </tr>
                </thead>
                <tbody>
                  {data.entries.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">Không có giao dịch trong khoảng này.</td></tr>}
                  {data.entries.map((e) => (
                    <tr key={`${e.source}-${e.id}`} className="border-b border-[var(--border-subtle)] last:border-0">
                      <td className={tdCls}>{formatDateTime(e.occurredAt)}</td>
                      <td className={tdCls}>{e.link ? <Link href={e.link} className="text-[var(--brand-primary)] hover:underline">{e.code}</Link> : e.code}</td>
                      <td className={tdCls}>{e.category}{e.note ? <div className="text-xs text-[var(--text-secondary)]">{e.note}</div> : null}</td>
                      <td className={tdCls}>{e.counterparty ?? "—"}</td>
                      <td className={tdCls}>{FUND_LABEL[e.fund]}</td>
                      <td className={`${tdCls} text-right font-medium text-emerald-700`}>{e.direction === "IN" ? formatVnd(e.amountVnd) : ""}</td>
                      <td className={`${tdCls} text-right font-medium text-[var(--status-danger)]`}>{e.direction === "OUT" ? formatVnd(e.amountVnd) : ""}</td>
                      <td className={`${tdCls} text-right`}>
                        {e.cancellable && <button type="button" className="text-xs text-[var(--text-secondary)] hover:text-[var(--status-danger)]" disabled={busy} onClick={() => void cancel(e.id, e.code)}>Hủy phiếu</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </main>
  );
}

function FundCard({ title, t, strong }: { title: string; t: FundTotals; strong?: boolean }) {
  return (
    <section className={`rounded-lg border border-[var(--border-subtle)] p-4 ${strong ? "bg-[var(--bg-surface)] ring-1 ring-[var(--brand-primary)]/30" : "bg-[var(--bg-surface)]"}`}>
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{formatVnd(t.closing)}</p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-xs text-[var(--text-secondary)]">
        <div><dt>Đầu kỳ</dt><dd className="tabular-nums text-[var(--text-primary)]">{formatVnd(t.opening)}</dd></div>
        <div><dt>Thu</dt><dd className="tabular-nums text-[var(--text-primary)]">+{formatVnd(t.in)}</dd></div>
        <div><dt>Chi</dt><dd className="tabular-nums text-[var(--text-primary)]">-{formatVnd(t.out)}</dd></div>
      </dl>
    </section>
  );
}
