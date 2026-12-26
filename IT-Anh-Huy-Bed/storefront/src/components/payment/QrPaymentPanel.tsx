"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Loader2, QrCode } from "lucide-react";
import { ApiError, getOrderPayment, type OrderPaymentInfo } from "@/lib/api-client";
import { formatVnd } from "@/lib/format";

const POLL_MS = 4000;
const STOP_AFTER_MS = 30 * 60 * 1000;

/**
 * Khung chuyển khoản QR cho một đơn: mã QR đúng số tiền + nội dung, các dòng thông tin có nút chép,
 * và tự hỏi lại máy chủ vài giây một lần. Tiền về (qua SePay) là khung tự đổi sang "Đã nhận thanh toán".
 */
export function QrPaymentPanel({ orderCode, phone, method }: { orderCode: string; phone: string; method?: "BANK" | "MOMO" }) {
  const [info, setInfo] = useState<OrderPaymentInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const started = useRef(Date.now());

  const load = useCallback(async () => {
    try {
      const i = await getOrderPayment(orderCode, phone);
      setInfo(i);
      setError(null);
      return i;
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Không tải được thông tin thanh toán.");
      return null;
    }
  }, [orderCode, phone]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;
    const tick = async () => {
      const i = await load();
      if (!alive) return;
      if (i && i.remainingVnd <= 0) return;
      if (Date.now() - started.current > STOP_AFTER_MS) { setStopped(true); return; }
      timer = setTimeout(tick, document.hidden ? POLL_MS * 3 : POLL_MS);
    };
    void tick();
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [load]);

  const copy = (label: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 1500);
  };

  if (error && !info) {
    return <p className="rounded-[var(--radius-md)] bg-[#FDF1F1] p-4 text-sm text-[#991B1B]">{error}</p>;
  }
  if (!info) {
    return (
      <div className="flex items-center justify-center gap-2 p-8 text-[var(--text-secondary)]">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Đang tạo mã QR…
      </div>
    );
  }

  if (info.remainingVnd <= 0) {
    return (
      <div className="rounded-[var(--radius-lg)] bg-[var(--bg-sprout-soft)] p-6 text-center" role="status">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--brand-sage)]" aria-hidden="true" />
        <p className="mt-3 text-xl font-semibold text-[var(--brand-primary)]">Đã nhận thanh toán {formatVnd(info.paidVnd)}</p>
        <p className="mt-1 text-[var(--text-secondary)]">
          {info.orderStatus === "CONFIRMED" || info.orderStatus === "PROCESSING" || info.orderStatus === "COMPLETED"
            ? "Đơn hàng đã được xác nhận. Cửa hàng sẽ liên hệ giao hàng cho bạn."
            : "Cửa hàng sẽ xác nhận đơn và liên hệ giao hàng cho bạn."}
        </p>
      </div>
    );
  }

  const useMomo = method ? method === "MOMO" : info.preferredPayment === "MOMO";
  if (useMomo && info.momoEnabled && info.momoPhone) {
    return <MomoBox info={info} copied={copied} copy={copy} stopped={stopped} onRetry={() => { started.current = Date.now(); setStopped(false); void load(); }} />;
  }

  if (!info.qrEnabled || !info.qrUrl) {
    return (
      <p className="rounded-[var(--radius-md)] bg-[var(--bg-mist-soft)] p-4 text-sm text-[var(--text-secondary)]">
        Cửa hàng chưa bật chuyển khoản QR. Nhân viên sẽ gọi hướng dẫn thanh toán cho bạn.
      </p>
    );
  }

  const rows: { label: string; value: string; copyText?: string; strong?: boolean }[] = [
    { label: "Số tiền", value: formatVnd(info.remainingVnd), copyText: String(info.remainingVnd), strong: true },
    { label: "Nội dung chuyển khoản", value: info.transferContent, copyText: info.transferContent, strong: true },
    { label: "Số tài khoản", value: info.bankAccount ?? "", copyText: info.bankAccount ?? "" },
    { label: "Chủ tài khoản", value: info.bankAccountName ?? "" },
  ];

  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--bg-surface)] p-5 text-left shadow-[var(--shadow-card)] sm:p-6">
      <div className="flex items-center gap-2 text-[var(--brand-primary)]">
        <QrCode className="h-5 w-5" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Quét mã để chuyển khoản</h2>
      </div>
      <div className="mt-4 grid items-start gap-5 sm:grid-cols-[220px_1fr]">
        <div className="mx-auto w-full max-w-[240px] rounded-[var(--radius-md)] bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={info.qrUrl} alt={`Mã QR chuyển ${formatVnd(info.remainingVnd)} cho đơn ${info.orderCode}`} className="h-auto w-full" />
        </div>
        <dl className="space-y-3 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2">
              <div>
                <dt className="text-[var(--text-secondary)]">{r.label}</dt>
                <dd className={r.strong ? "text-base font-bold text-[var(--brand-accent)]" : "font-medium text-[var(--text-primary)]"}>{r.value}</dd>
              </div>
              {r.copyText && (
                <button type="button" onClick={() => copy(r.label, r.copyText!)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--brand-primary)]">
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" /> {copied === r.label ? "Đã chép" : "Chép"}
                </button>
              )}
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-4 rounded-[var(--radius-sm)] bg-[var(--bg-dawn-soft)] p-3 text-sm text-[var(--text-primary)]">
        Giữ nguyên <b>nội dung {info.transferContent}</b> khi chuyển để hệ thống tự nhận tiền.
        {info.paidVnd > 0 && <> Đã nhận {formatVnd(info.paidVnd)}, còn {formatVnd(info.remainingVnd)}.</>}
      </p>
      <div className="mt-3 flex items-center gap-2 text-sm text-[var(--text-secondary)]" aria-live="polite">
        {stopped ? (
          <>
            Đã ngừng tự kiểm tra.{" "}
            <button type="button" className="font-semibold text-[var(--brand-primary)] underline" onClick={() => { started.current = Date.now(); setStopped(false); void load(); }}>
              Kiểm tra lại
            </button>
          </>
        ) : (
          <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang chờ tiền về, trang sẽ tự cập nhật…</>
        )}
      </div>
      <p className="mt-2 text-xs text-[var(--text-secondary)]">
        Đóng trang cũng không sao: mở lại ở{" "}
        <Link className="underline" href={`/thanh-toan?ma=${encodeURIComponent(info.orderCode)}`}>trang thanh toán</Link> bằng mã đơn và số điện thoại.
      </p>
    </div>
  );
}

function MomoBox({ info, copied, copy, stopped, onRetry }: {
  info: OrderPaymentInfo; copied: string | null; copy: (label: string, text: string) => void; stopped: boolean; onRetry: () => void;
}) {
  const rows: { label: string; value: string; copyText?: string; strong?: boolean }[] = [
    { label: "Số tiền", value: formatVnd(info.remainingVnd), copyText: String(info.remainingVnd), strong: true },
    { label: "Lời nhắn / nội dung", value: info.transferContent, copyText: info.transferContent, strong: true },
    { label: "Số MoMo nhận tiền", value: info.momoPhone ?? "", copyText: info.momoPhone ?? "" },
    ...(info.momoName ? [{ label: "Người nhận", value: info.momoName }] : []),
  ];
  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--bg-surface)] p-5 text-left shadow-[var(--shadow-card)] sm:p-6">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#a50064] text-xs font-bold text-white" aria-hidden="true">Mo</span>
        <h2 className="text-lg font-semibold text-[var(--brand-primary)]">Chuyển tiền qua ví MoMo</h2>
      </div>
      <div className={`mt-4 grid items-start gap-5 ${info.momoQrUrl ? "sm:grid-cols-[220px_1fr]" : ""}`}>
        {info.momoQrUrl && (
          <div className="mx-auto w-full max-w-[240px] rounded-[var(--radius-md)] bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={info.momoQrUrl} alt="Mã QR nhận tiền MoMo của cửa hàng" className="h-auto w-full" />
          </div>
        )}
        <dl className="space-y-3 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2">
              <div>
                <dt className="text-[var(--text-secondary)]">{r.label}</dt>
                <dd className={r.strong ? "text-base font-bold text-[var(--brand-accent)]" : "font-medium text-[var(--text-primary)]"}>{r.value}</dd>
              </div>
              {r.copyText && (
                <button type="button" onClick={() => copy(r.label, r.copyText!)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--brand-primary)]">
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" /> {copied === r.label ? "Đã chép" : "Chép"}
                </button>
              )}
            </div>
          ))}
        </dl>
      </div>
      <ol className="mt-4 list-decimal space-y-1 rounded-[var(--radius-sm)] bg-[var(--bg-dawn-soft)] p-3 pl-8 text-sm text-[var(--text-primary)]">
        <li>Mở app MoMo, chọn {info.momoQrUrl ? "Quét mã và quét QR ở trên" : "Chuyển tiền và nhập số MoMo ở trên"}.</li>
        <li>Nhập đúng số tiền <b>{formatVnd(info.remainingVnd)}</b> và lời nhắn <b>{info.transferContent}</b>.</li>
        <li>Cửa hàng kiểm tra và xác nhận đơn, trang này tự cập nhật.</li>
      </ol>
      {info.paidVnd > 0 && <p className="mt-2 text-sm">Đã nhận {formatVnd(info.paidVnd)}, còn {formatVnd(info.remainingVnd)}.</p>}
      <div className="mt-3 flex items-center gap-2 text-sm text-[var(--text-secondary)]" aria-live="polite">
        {stopped ? (
          <>Đã ngừng tự kiểm tra. <button type="button" className="font-semibold text-[var(--brand-primary)] underline" onClick={onRetry}>Kiểm tra lại</button></>
        ) : (
          <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang chờ cửa hàng xác nhận đã nhận tiền…</>
        )}
      </div>
    </div>
  );
}
