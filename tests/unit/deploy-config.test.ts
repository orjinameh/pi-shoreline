import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Cross-plan contracts pasted verbatim:
// function loadConfig(env: NodeJS.ProcessEnv): AppConfig
// check:human-gates

const read = (relativePath: string): string =>
  readFileSync(new URL(`../../${relativePath}`, import.meta.url), 'utf8');

describe('deploy configuration', () => {
  it('sets the PiNet CSP headers and never sets X-Frame-Options', () => {
    const config = read('next.config.ts');
    // Next.js injects inline RSC bootstrap scripts; without 'unsafe-inline' (or a nonce)
    // the production CSP blocks hydration and every client component stays inert.
    expect(config).toContain("script-src 'self' 'unsafe-inline' https://sdk.minepi.com");
    expect(config).toContain("frame-ancestors 'self' https://*.pinet.com https://*.minepi.com");
    expect(config).toContain(
      "connect-src 'self' https://sdk.minepi.com https://socialchain.app https://api.minepi.com",
    );
    expect(config).toContain("key: 'Content-Security-Policy'");
    expect(config).not.toContain('X-Frame-Options');
  });

  it('documents env var names and purposes only, never values', () => {
    const doc = read('docs/gates/env-vars.md');
    for (const name of ['PI_MODE', 'MONGODB_URI', 'PI_API_KEY', 'PI_BASE_URL', 'PORT']) {
      expect(doc).toContain(name);
    }
    expect(doc).not.toMatch(/[A-Z][A-Z0-9_]*\s*=\s*\S+/);
    expect(doc).not.toMatch(/https?:\/\//);
  });
});
