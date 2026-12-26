import Link from "next/link";
import { ArrowLeft, BedDouble, Search } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-lg rounded-xl border border-[var(--border-subtle)] bg-white p-8 text-center shadow-[var(--shadow-xs)] sm:p-10">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bg-dawn-soft)] text-[var(--brand-gold-deep)]">
          <BedDouble className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--brand-gold-deep)]">
          Lỗi 404
        </p>
        <h1 className="font-editorial mt-1.5 text-2xl font-semibold text-[var(--brand-primary)] sm:text-[28px]">
          Không tìm thấy trang bạn yêu cầu
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Đường dẫn có thể đã thay đổi hoặc sản phẩm đã được cập nhật sang bộ sưu tập mới.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-cta">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Về trang chủ</span>
          </Link>
          <Link href="/san-pham" className="btn-line">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Xem bộ sưu tập</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
