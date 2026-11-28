import type { NextConfig } from 'next';

// Config loader from foundation task 1.2 (verbatim):
// function loadConfig(env: NodeJS.ProcessEnv): AppConfig
// Human-gated checklist contract consumed downstream (verbatim): check:human-gates

const PI_NET_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://sdk.minepi.com",
  "connect-src 'self' https://sdk.minepi.com https://socialchain.app https://api.minepi.com",
  "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
].join('; ');

const nextConfig: NextConfig = {
  async headers() {
    if (process.env.NODE_ENV !== 'production') {
      return [];
    }

    return [
      {
        source: '/:path*',
        headers: [{ key: 'Content-Security-Policy', value: PI_NET_CSP }],
      },
    ];
  },
};

export default nextConfig;
