import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR || ".next", // lets a test build run beside the dev server
  output: "standalone", // minimal server bundle for the Docker image
  // One assessment save can carry several evidence files (each up to MAX_UPLOAD_MB, default 10 MB).
  experimental: { serverActions: { bodySizeLimit: "50mb" } },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The checker links to external registries and posts sign-out to this origin.
      { source: "/registry-checker", headers: [{ key: "Referrer-Policy", value: "same-origin" }] },
    ];
  },
};

export default nextConfig;
