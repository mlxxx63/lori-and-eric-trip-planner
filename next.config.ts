import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // Their photos are kept out of the public code, so only a build that has them shows them.
  env: { NEXT_PUBLIC_PHOTOS: existsSync('public/photos/together.webp') ? 'yes' : '' },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // Trip codes live in links, so never leak them to other sites or search engines.
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default config;
