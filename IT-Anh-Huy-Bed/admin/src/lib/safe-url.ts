/**
 * Chỉ cho phép link an toàn khi link lấy từ dữ liệu (cài đặt, đơn vị vận chuyển, ảnh...):
 * http(s), tel:, mailto: hoặc đường dẫn nội bộ "/...". Mọi thứ khác (javascript:, data:, vbscript:...) bị thay bằng fallback.
 */
export function safeHref(url: string | null | undefined, fallback = "#"): string {
  const v = (url ?? "").trim();
  if (!v) return fallback;
  if (v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\")) return v;
  try {
    const u = new URL(v);
    return ["http:", "https:", "tel:", "mailto:"].includes(u.protocol) ? u.href : fallback;
  } catch {
    return fallback;
  }
}
