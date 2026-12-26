import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Header bảo mật cho mọi trang. Content-Security-Policy (có nonce) do src/middleware.ts gửi.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "media.suckhoegiacngu-anhhuy.com" },
      { protocol: "http", hostname: "localhost", port: "8080", pathname: "/media/**" },
    ],
  },
  // Chạy thử trên laptop: API và ảnh ("/api/v1/...", "/media/...") đi qua chính cổng này tới backend,
  // nên máy khác cùng Wi-Fi mở được bằng IP của laptop mà không cần build lại khi IP đổi.
  async rewrites() {
    const backend = process.env.LOCAL_BACKEND_URL;
    return backend
      ? [
          { source: "/api/v1/:path*", destination: `${backend}/api/v1/:path*` },
          { source: "/media/:path*", destination: `${backend}/media/:path*` },
        ]
      : [];
  },
};

export default nextConfig;
