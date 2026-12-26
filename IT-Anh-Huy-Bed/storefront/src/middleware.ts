import { NextResponse, type NextRequest } from "next/server";

/**
 * Content-Security-Policy với nonce ngẫu nhiên cho từng request.
 * Luôn đồng bộ fallback API origin với src/lib/api-client.ts ("http://localhost:8080/api/v1")
 * để khi chạy local (next dev / next start không đặt NEXT_PUBLIC_API_URL) trình duyệt không chặn fetch API/ảnh.
 */
function apiOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1";
  try {
    return raw.startsWith("http") ? new URL(raw).origin : "";
  } catch {
    return "";
  }
}

export function buildCsp(nonce: string): string {
  const api = apiOrigin();
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https:${api ? ` ${api}` : ""}`,
    "font-src 'self' data:",
    `connect-src 'self'${api ? ` ${api}` : ""}${dev ? " ws: wss:" : ""}`,
    `media-src 'self' blob: https:${api ? ` ${api}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|logo-badge.png|og-cover.png|api/v1|media/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
