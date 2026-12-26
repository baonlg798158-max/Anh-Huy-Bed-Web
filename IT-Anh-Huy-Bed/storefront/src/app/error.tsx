"use client";

import Link from "next/link";
import { AlertCircle, RefreshCw } from "lucide-react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-lg rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center shadow-[var(--shadow-xs)] sm:p-10">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-xl bg-[#FDF2EF] text-[#991B1B]">
          <AlertCircle className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="font-editorial mt-4 text-2xl font-semibold text-[var(--brand-primary)]">
          Đã có sự cố tạm thời khi hiển thị trang
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Giỏ hàng của bạn vẫn được giữ nguyên an toàn. Hãy bấm tải lại trang hoặc quay về trang chủ.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => reset()} className="btn-cta">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Thử tải lại</span>
          </button>
          <Link href="/" className="btn-line">
            Về trang chủ
          </Link>
        </div>
      </div>
    </div>
  );
}
