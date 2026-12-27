import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";
import { prepareAssets } from "./scripts/prepareAssets";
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
    return {
      // Keep existing logo URLs (including the offline cache keys) intact.
      beforeFiles: ['beside-light', 'v6-logo-dark', 'v6-logo-light'].map(name => ({
        source: `/images/logo/${name}.png`,
        destination: `/optimized/${name}.webp`,
        has: [{ type: 'header' as const, key: 'accept', value: '.*image/webp.*' }],
      })),
      afterFiles: [
        {
          source: '/api/:path*',
          destination: `${BACKEND_URL}/api/:path*`,
        },
      ],
      fallback: [],
    };
  },
};

export default async function config(phase: string) {
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_BUILD) {
    await prepareAssets();
  }
  return nextConfig;
}
