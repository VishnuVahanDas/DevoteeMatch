/**
 * Security headers for DevoteeMatch
 * - X-Frame-Options: DENY — prevents clickjacking
 * - X-Content-Type-Options: nosniff — prevents MIME sniffing
 * - Referrer-Policy: strict-origin-when-cross-origin — limits referrer leakage
 * - X-XSS-Protection: 1; mode=block — legacy XSS filter
 * - Strict-Transport-Security: 2 year max-age with preload — enforces HTTPS
 * - Permissions-Policy: restricts camera, mic, geolocation
 * - Content-Security-Policy: restricts script/style/img sources, disallows framing
 */

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // Allow larger body size for Server Actions (profile photo uploads)
  serverActions: {
    bodySizeLimit: '4mb',
  },
  // pdfkit reads its .afm font-metric files from disk via a path relative to
  // its own __dirname at runtime; bundling it rewrites that path and breaks
  // the lookup (ENOENT on Helvetica.afm), so keep it as a native require().
  serverExternalPackages: ['pdfkit'],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // unsafe-inline for next.js inline scripts
              "style-src 'self' 'unsafe-inline'", // unsafe-inline for tailwind/styles
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self' ws: wss:",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
