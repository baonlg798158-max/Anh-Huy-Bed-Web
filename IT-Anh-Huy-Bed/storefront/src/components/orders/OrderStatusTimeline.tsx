import { Check, CircleDot, PackageX, RotateCcw } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { OrderTimelineStep } from "@/lib/types";

const STEP_LABELS: Record<string, string> = {
  PLACED: "Đã đặt",
  CONFIRMED: "Đã xác nhận",
  PACKING: "Đang đóng gói",
  SHIPPING: "Đang giao",
  DELIVERED: "Đã giao",
  CANCELLED: "Đã hủy",
  RETURNED: "Trả hàng",
};

const STATE_TEXT: Record<OrderTimelineStep["state"], string> = {
  DONE: "đã xong",
  CURRENT: "bước hiện tại",
  UPCOMING: "chưa tới",
};

interface Props {
  steps?: OrderTimelineStep[] | null;
  headingId: string;
}

/**
 * Hành trình đơn hàng cho khách: Đã đặt → Đã xác nhận → Đang đóng gói → Đang giao → Đã giao
 * (kết thúc bằng Đã hủy / Trả hàng khi có). Chỉ hiện tên bước và thời gian.
 */
export function OrderStatusTimeline({ steps, headingId }: Props) {
  if (!steps || steps.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      <h3
        id={headingId}
        className="text-sm font-semibold text-[var(--brand-primary)]"
      >
        Hành trình đơn hàng
      </h3>
      <ol className="mt-3">
        {steps.map((step, idx) => {
          const label = STEP_LABELS[step.code] ?? step.label;
          const isCurrent = step.state === "CURRENT";
          const isDone = step.state === "DONE";
          const isStop = step.code === "CANCELLED" || step.code === "RETURNED";
          const isLast = idx === steps.length - 1;
          const nextReached =
            !isLast && steps[idx + 1].state !== "UPCOMING";

          let dotClass =
            "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]";
          if (isDone) {
            dotClass =
              "border-[var(--brand-accent)] bg-[var(--brand-accent)] text-white";
          }
          if (isCurrent) {
            dotClass = isStop
              ? "border-[#991B1B] bg-[#FDF1F1] text-[#991B1B]"
              : "border-[var(--brand-accent)] bg-[var(--bg-surface)] text-[var(--brand-accent)] ring-4 ring-[var(--brand-accent)]/15";
          }

          let Icon = Check;
          if (isCurrent) Icon = CircleDot;
          if (step.code === "CANCELLED") Icon = PackageX;
          if (step.code === "RETURNED") Icon = RotateCcw;

          return (
            <li
              key={step.code}
              aria-current={isCurrent ? "step" : undefined}
              className="relative flex gap-3 pb-4 last:pb-0"
            >
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 ${
                    nextReached
                      ? "bg-[var(--brand-accent)]"
                      : "bg-[var(--border-subtle)]"
                  }`}
                />
              )}
              <span
                aria-hidden="true"
                className={`relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${dotClass}`}
              >
                {step.state === "UPCOMING" ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                ) : (
                  <Icon className="h-3.5 w-3.5" />
                )}
              </span>
              <div className="min-w-0 pt-0.5">
                <p
                  className={`text-sm ${
                    isCurrent
                      ? `font-semibold ${isStop ? "text-[#991B1B]" : "text-[var(--brand-primary)]"}`
                      : isDone
                        ? "font-medium text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)]"
                  }`}
                >
                  {label}
                  <span className="sr-only"> ({STATE_TEXT[step.state]})</span>
                  {isCurrent && (
                    <span
                      aria-hidden="true"
                      className="ml-2 rounded-[var(--radius-sm)] bg-[var(--bg-surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Hiện tại
                    </span>
                  )}
                </p>
                {step.at && step.state !== "UPCOMING" && (
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    <time dateTime={step.at}>{formatDate(step.at)}</time>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
