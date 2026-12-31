/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  compress: true,
  // Isolated development keeps generated files outside the checkout.
  ...(process.env.TASALLY_SERVER_DATA_DIR ? { agentRules: false } : {}),

  // Keep the canonical Arabic URLs while using ASCII prerender segment keys.
  async rewrites() {
    return [
      { source: '/opengraph-image', destination: '/opengraph-image.png' },
      { source: '/twitter-image', destination: '/opengraph-image.png' },
      { source: encodeURI('/تسالي'), destination: '/ar/tasally' },
      { source: encodeURI('/العاب-تسالي'), destination: '/ar/games' },
      { source: encodeURI('/العاب-ذكاء-يومية'), destination: '/ar/daily-brain-games' },
    ];
  },

  async redirects() {
    return [
      { source: encodeURI('/الأسئلة-الشائعة'), destination: '/faq', permanent: false },
    ];
  },

  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  
  // Security Headers - Comprehensive Protection
  async headers() {
    const isProductionContext =
      process.env.VERCEL_ENV ? process.env.VERCEL_ENV === 'production' : process.env.NODE_ENV === 'production';

    const robotsHeader = isProductionContext
      ? { key: 'X-Robots-Tag', value: 'index, follow, max-image-preview:large' }
      : { key: 'X-Robots-Tag', value: 'noindex, nofollow' };

    return [
      {
        // Apply page/API security headers; the deployment adapter owns static asset headers.
        source: '/((?!_next/static).*)',
        headers: [
          // Strict Content Security Policy - Prevent XSS
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              process.env.NODE_ENV === "production"
                ? "script-src 'self' 'unsafe-inline'"
                : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'", // unsafe-inline needed for Tailwind
              "img-src 'self' data: blob: https://lh3.googleusercontent.com",
              "font-src 'self' data:",
              "connect-src 'self' https://formspree.io https://api.dictionaryapi.dev https://accounts.google.com https://www.googleapis.com",
              "worker-src 'self'", // Allow same-origin service workers (PWA)
              "frame-ancestors 'none'", // Prevent clickjacking
              "base-uri 'self'",
              "form-action 'self'",
              ...(process.env.VERCEL_ENV || process.env.CONTEXT === "production" ? ["upgrade-insecure-requests"] : []),
            ].join('; '),
          },
          // Prevent clickjacking
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          // Prevent MIME type sniffing
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          // Enable XSS protection in older browsers
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          // Force HTTPS (when in production)
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          // Control referrer information
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // Permissions policy - restrict features
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
          robotsHeader,
        ],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/icons/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/themes/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/(sitemap.xml|robots.txt|manifest.webmanifest|manifest-ar.webmanifest)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, stale-while-revalidate=86400',
          },
        ],
      },
    ];
  },

  // Production optimizations
  reactStrictMode: true,
  poweredByHeader: false, // Hide 'X-Powered-By: Next.js' header
};

export default nextConfig;
