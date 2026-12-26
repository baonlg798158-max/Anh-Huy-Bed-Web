"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Copy, KeyRound, RefreshCw } from "lucide-react";
import { bankApi, randomSecret, TXN_STATUS_LABELS, webhookUrl, type BankSummary, type BankTxn, type MomoPending, type PaymentConfig, type TxnStatus } from "@/lib/bank-api";
import { formatDateTime, formatVnd } from "@/lib/format";
import type { PageResponse } from "@/lib/types";
import { Card, Field, Loading, Notice, PageHeader, btnGhost, btnPrimary, errText, inputCls, tdCls, thCls } from "@/components/ui/kit";

const TABS: { key: string; label: string }[] = [
  { key: "", label: "Tất cả" },
  { key: "UNMATCHED", label: "Chưa khớp" },
  { key: "MATCHED", label: "Đã khớp đủ" },
  { key: "PARTIAL", label: "Còn thiếu" },
  { key: "OVERPAID", label: "Chuyển thừa" },
  { key: "IGNORED", label: "Bỏ qua" },
];
const TONE: Record<TxnStatus, string> = {
  MATCHED: "bg-emerald-50 text-emerald-700", PARTIAL: "bg-amber-50 text-amber-700", OVERPAID: "bg-sky-50 text-sky-700",
  UNMATCHED: "bg-red-50 text-red-700", IGNORED: "bg-gray-100 text-gray-600", OUTGOING: "bg-gray-100 text-gray-600",
};

export default function BankPaymentsPage() {
  const [cfg, setCfg] = useState<PaymentConfig | null>(null);
  const [sum, setSum] = useState<BankSummary | null>(null);
  const [data, setData] = useState<PageResponse<BankTxn> | null>(null);
  const [tab, setTab] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [secret, setSecret] = useState("");
  const [matchFor, setMatchFor] = useState<number | null>(null);
  const [matchCode, setMatchCode] = useState("");
  const [sim, setSim] = useState({ orderCode: "", amount: "" });
  const [momo, setMomo] = useState<MomoPending[]>([]);

  const load = useCallback(async () => {
    try {
      const [c, s, d] = await Promise.all([bankApi.config(), bankApi.summary(), bankApi.list({ status: tab, q, page })]);
      setCfg(c); setSum(s); setData(d);
      setMomo(await bankApi.momoPending().catch(() => []));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không tải được giao dịch.") });
    }
  }, [tab, q, page]);
  useEffect(() => void load(), [load]);
  // Tự làm mới mỗi 15 giây để thấy tiền về.
  useEffect(() => {
    const t = setInterval(() => void load(), 15000);
    return () => clearInterval(t);
  }, [load]);

  async function saveCfg(patch: Parameters<typeof bankApi.saveConfig>[0], okText: string) {
    try {
      setCfg(await bankApi.saveConfig(patch));
      setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: errText(e, "Không lưu được (cần quyền chủ cửa hàng).") });
    }
  }
  async function doMatch(id: number) {
    try {
      const r = await bankApi.match(id, matchCode.trim());
      setMsg({ ok: true, text: `Đã khớp vào đơn ${r.orderCode}: ghi nhận ${formatVnd(r.appliedVnd)} (${TXN_STATUS_LABELS[r.status]}).` });
      setMatchFor(null); setMatchCode("");
      void load();
    } catch (e) { setMsg({ ok: false, text: errText(e, "Không khớp được.") }); }
  }
  async function doMomo(m: MomoPending) {
    try {
      await bankApi.momoReceived(m.orderId);
      setMsg({ ok: true, text: `Đã ghi nhận tiền MoMo cho đơn ${m.orderCode}.` });
      void load();
    } catch (e) { setMsg({ ok: false, text: errText(e, "Không ghi nhận được.") }); }
  }
  async function doIgnore(id: number) {
    try { await bankApi.ignore(id); void load(); } catch (e) { setMsg({ ok: false, text: errText(e, "Không bỏ qua được.") }); }
  }
  async function doSimulate() {
    const amount = Number(sim.amount.replace(/[^\d]/g, ""));
    try {
      const r = await bankApi.simulate({ orderCode: sim.orderCode.trim() || undefined, amountVnd: amount });
      setMsg({ ok: r.status !== "UNMATCHED", text: r.orderCode
        ? `Giả lập xong: đơn ${r.orderCode} nhận ${formatVnd(r.appliedVnd)} (${TXN_STATUS_LABELS[r.status]}).`
        : "Giả lập xong nhưng không khớp đơn nào. Kiểm tra lại mã đơn." });
      void load();
    } catch (e) { setMsg({ ok: false, text: errText(e, "Không giả lập được.") }); }
  }

  if (!cfg) return <Loading />;
  const hook = webhookUrl(cfg.webhookPath);
  const copy = (t: string) => void navigator.clipboard?.writeText(t);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Thanh toán QR & MoMo"
        subtitle="Khách quét QR, tiền vào tài khoản là đơn tự ghi nhận thanh toán và tự xác nhận."
        actions={<button type="button" className={btnGhost} onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Làm mới</button>}
      />
      <Notice msg={msg} />

      {sum && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card><div className="text-xs text-[var(--text-secondary)]">Tiền vào hôm nay</div><div className="mt-1 text-xl font-semibold">{formatVnd(sum.todayInVnd)}</div></Card>
          <Card><div className="text-xs text-[var(--text-secondary)]">Giao dịch khớp đơn hôm nay</div><div className="mt-1 text-xl font-semibold">{sum.todayMatchedCount}</div></Card>
          <Card><div className="text-xs text-[var(--text-secondary)]">Chưa khớp, cần xem</div><div className={`mt-1 text-xl font-semibold ${sum.unmatchedCount ? "text-red-600" : ""}`}>{sum.unmatchedCount} · {formatVnd(sum.unmatchedVnd)}</div></Card>
        </div>
      )}

      {momo.length > 0 && (
        <Card title={`Đơn chờ tiền MoMo (${momo.length})`}>
          <p className="mb-2 text-sm text-[var(--text-secondary)]">MoMo cá nhân không tự báo tiền về. Mở app MoMo, thấy khoản chuyển có nội dung là mã đơn thì bấm &quot;Đã nhận&quot;.</p>
          <table className="w-full">
            <thead><tr><th className={thCls}>Đơn</th><th className={thCls}>Khách</th><th className={thCls}>Nội dung khách ghi</th><th className={thCls}>Còn phải thu</th><th className={thCls}></th></tr></thead>
            <tbody>
              {momo.map((m) => (
                <tr key={m.orderId} className="border-t border-[var(--border)]">
                  <td className={tdCls}><Link className="text-[var(--brand-primary)] underline" href={`/orders/${m.orderId}`}>{m.orderCode}</Link><div className="text-xs text-[var(--text-secondary)]">{formatDateTime(m.createdAt)}</div></td>
                  <td className={tdCls}>{m.customerName}<div className="text-xs text-[var(--text-secondary)]">{m.customerPhone}</div></td>
                  <td className={`${tdCls} font-mono`}>{m.orderCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase()}</td>
                  <td className={`${tdCls} font-semibold`}>{formatVnd(m.totalVnd - m.paidVnd)}</td>
                  <td className={tdCls}><button type="button" className={btnPrimary} onClick={() => void doMomo(m)}>Đã nhận</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card title="Giao dịch ngân hàng">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => { setTab(t.key); setPage(0); }}
              className={`rounded-lg border px-3 py-1.5 text-sm ${tab === t.key ? "border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white" : "border-[var(--border)]"}`}>
              {t.label}
            </button>
          ))}
          <input className={`${inputCls} ml-auto w-64!`} placeholder="Tìm nội dung, mã đơn" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className={thCls}>Thời gian</th><th className={thCls}>Số tiền</th><th className={thCls}>Nội dung chuyển khoản</th><th className={thCls}>Trạng thái</th><th className={thCls}>Đơn hàng</th><th className={thCls}></th></tr></thead>
            <tbody>
              {data?.items.map((t) => (
                <tr key={t.id} className="border-t border-[var(--border)]">
                  <td className={tdCls}>{formatDateTime(t.txnTime)}<div className="text-xs text-[var(--text-secondary)]">{t.provider === "TEST" ? "Giả lập" : t.gateway} · #{t.providerTxnId}</div></td>
                  <td className={`${tdCls} font-semibold ${t.transferType === "OUT" ? "text-gray-500" : ""}`}>{t.transferType === "OUT" ? "-" : "+"}{formatVnd(t.amountVnd)}</td>
                  <td className={`${tdCls} max-w-[320px] break-words`}>{t.content}</td>
                  <td className={tdCls}>
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${TONE[t.status]}`}>{TXN_STATUS_LABELS[t.status]}</span>
                    {t.note && <div className="mt-1 text-xs text-[var(--text-secondary)]">{t.note}</div>}
                    {t.matchedByName && <div className="text-xs text-[var(--text-secondary)]">bởi {t.matchedByName}</div>}
                  </td>
                  <td className={tdCls}>
                    {t.orderId ? <Link className="text-[var(--brand-primary)] underline" href={`/orders/${t.orderId}`}>{t.orderCode}</Link> : "—"}
                    {t.appliedVnd > 0 && <div className="text-xs text-[var(--text-secondary)]">ghi nhận {formatVnd(t.appliedVnd)}</div>}
                  </td>
                  <td className={`${tdCls} whitespace-nowrap`}>
                    {t.status === "UNMATCHED" && t.transferType === "IN" && (matchFor === t.id ? (
                      <div className="flex items-center gap-1">
                        <input className={`${inputCls} w-40!`} autoFocus placeholder="Mã đơn" value={matchCode} onChange={(e) => setMatchCode(e.target.value)} />
                        <button type="button" className={btnPrimary} onClick={() => void doMatch(t.id)}>Khớp</button>
                        <button type="button" className={btnGhost} onClick={() => setMatchFor(null)}>Hủy</button>
                      </div>
                    ) : (
                      <div className="flex gap-1">
                        <button type="button" className={btnGhost} onClick={() => { setMatchFor(t.id); setMatchCode(""); }}>Khớp đơn</button>
                        <button type="button" className={btnGhost} onClick={() => void doIgnore(t.id)}>Bỏ qua</button>
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
              {data && data.items.length === 0 && <tr><td className={`${tdCls} py-8 text-center text-[var(--text-secondary)]`} colSpan={6}>Chưa có giao dịch nào.</td></tr>}
            </tbody>
          </table>
        </div>
        {data && data.totalPages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2 text-sm">
            <button type="button" className={btnGhost} disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button>
            <span>Trang {page + 1}/{data.totalPages}</span>
            <button type="button" className={btnGhost} disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Sau</button>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Cài đặt">
          <div className="space-y-3 text-sm">
            {!cfg.bankReady && <p className="rounded bg-amber-50 p-2 text-amber-800">Chưa có tài khoản nhận tiền. Điền mã ngân hàng, số tài khoản, tên chủ tài khoản ở <Link className="underline" href="/settings/general">Cài đặt chung</Link> thì web mới hiện QR.</p>}
            {cfg.bankReady && <p>Tài khoản nhận: <b>{cfg.bankAccount}</b> · {cfg.bankAccountName} (BIN {cfg.bankBin})</p>}
            <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.qrEnabled} disabled={!cfg.bankReady} onChange={(e) => void saveCfg({ qrEnabled: e.target.checked }, "Đã lưu.")} /> Cho khách chọn "Chuyển khoản QR" khi đặt hàng trên web</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={cfg.autoConfirm} onChange={(e) => void saveCfg({ autoConfirm: e.target.checked }, "Đã lưu.")} /> Tự xác nhận đơn khi đã nhận đủ tiền</label>
            <Field label="Địa chỉ webhook (dán vào SePay)">
              <div className="flex gap-1"><input className={inputCls} readOnly value={hook} /><button type="button" className={btnGhost} onClick={() => copy(hook)}><Copy className="h-4 w-4" /></button></div>
            </Field>
            {hook.includes("localhost") && <p className="text-xs text-amber-700">Đang chạy trên máy (localhost) nên SePay chưa gọi tới được. Khi đưa lên máy chủ thật, địa chỉ sẽ là https://api.suckhoegiacngu-anhhuy.com/api/v1/webhooks/sepay.</p>}
            <Field label="Kiểu xác thực">
              <select className={inputCls} value={cfg.authMode} onChange={(e) => void saveCfg({ authMode: e.target.value }, "Đã lưu.")}>
                <option value="APIKEY">API Key (đơn giản, khuyên dùng)</option>
                <option value="HMAC">HMAC-SHA256 (chữ ký)</option>
              </select>
            </Field>
            <Field label={cfg.authMode === "APIKEY" ? "API Key" : "Secret Key"} hint={cfg.hasSecret ? "Đã có khóa. Nhập khóa mới để thay." : "Chưa có khóa: webhook sẽ bị từ chối."}>
              <div className="flex gap-1">
                <input className={inputCls} value={secret} placeholder={cfg.hasSecret ? "••••••••" : "Bấm tạo khóa"} onChange={(e) => setSecret(e.target.value)} />
                <button type="button" className={btnGhost} title="Tạo khóa ngẫu nhiên" onClick={() => setSecret(randomSecret())}><KeyRound className="h-4 w-4" /></button>
                {secret && <button type="button" className={btnGhost} onClick={() => copy(secret)}><Copy className="h-4 w-4" /></button>}
              </div>
            </Field>
            <button type="button" className={btnPrimary} disabled={!secret} onClick={() => void saveCfg({ secret }, "Đã lưu khóa. Dán đúng khóa này vào SePay.").then(() => setSecret(""))}>Lưu khóa</button>
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Kết nối SePay (làm một lần)">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              <li>Đăng ký tại my.sepay.vn và liên kết tài khoản ngân hàng nhận tiền (đúng số tài khoản ở bên trái).</li>
              <li>Vào <b>Công ty → Cấu hình chung → Cấu trúc mã thanh toán</b>, thêm tiền tố <b>AHB</b> (mã thanh toán trên web có dạng AHB + 12 số, viết hoa).</li>
              <li>Vào <b>Tích hợp → Webhooks → Thêm webhook</b>. Bước 1: dán &quot;Địa chỉ webhook&quot;, sự kiện <b>Tiền vào</b>, bật tự gửi lại khi lỗi. Bước 2: chọn tài khoản nhận tiền. Bước 3: chọn <b>API Key</b> và dán khóa vừa tạo.</li>
              <li>Lưu lại. Mỗi khi khách chuyển khoản, giao dịch hiện ở bảng trên và đơn tự chuyển sang &quot;Đã thanh toán&quot;.</li>
            </ol>
          </Card>
          <Card title="Giả lập tiền vào (để thử)">
            <div className="flex flex-wrap items-end gap-2 text-sm">
              <Field label="Mã đơn"><input className={`${inputCls} w-48!`} value={sim.orderCode} placeholder="AHB-20261216-0001" onChange={(e) => setSim({ ...sim, orderCode: e.target.value })} /></Field>
              <Field label="Số tiền"><input className={`${inputCls} w-36!`} inputMode="numeric" value={sim.amount} placeholder="900000" onChange={(e) => setSim({ ...sim, amount: e.target.value })} /></Field>
              <button type="button" className={btnPrimary} disabled={!sim.amount} onClick={() => void doSimulate()}>Giả lập</button>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">Tạo một giao dịch giả như khách vừa chuyển khoản, đi qua đúng luồng tự khớp đơn. Giao dịch giả được ghi rõ là &quot;Giả lập&quot;.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
