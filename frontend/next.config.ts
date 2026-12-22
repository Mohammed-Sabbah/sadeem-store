import type { NextConfig } from "next";
import { randomUUID } from "node:crypto";
import { normalizeBackendOrigin } from "./shared/lib/backendOrigin";

const configuredBackendUrl = normalizeBackendOrigin(
  process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || ""
);
if (process.env.NODE_ENV === "production" && !configuredBackendUrl) {
  throw new Error("BACKEND_URL or NEXT_PUBLIC_API_URL must be configured in production");
}
const BACKEND_URL = configuredBackendUrl || "http://localhost:5000";

const nextConfig: NextConfig = {
  // Inline the same release marker in the client and the static version route.
  env: { NEXT_PUBLIC_SADEEM_BUILD: randomUUID() },
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/app-version',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
