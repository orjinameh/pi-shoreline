import { describe, expect, it } from 'vitest';
// Provider contract from Task 1.2: function loadConfig(env: NodeJS.ProcessEnv): AppConfig
import { loadConfig, type AppConfig, type PiMode } from '../../lib/config';

function asProcessEnv(values: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return values as NodeJS.ProcessEnv;
}

describe('loadConfig', () => {
  it('defaults to sandbox, local MongoDB, the public Pi base URL and port 3000', () => {
    const config: AppConfig = loadConfig(asProcessEnv({}));
    expect(config.piMode).toBe('sandbox');
    expect(config.mongoUri).toBe('mongodb://127.0.0.1:27017/pi-shoreline');
    expect(config.piBaseUrl).toBe('https://api.minepi.com');
    expect(config.port).toBe(3000);
    expect(config.piApiKey).toBeUndefined();
  });

  it('defaults to mock when NODE_ENV is test', () => {
    const config: AppConfig = loadConfig(asProcessEnv({ NODE_ENV: 'test' }));
    const mode: PiMode = config.piMode;
    expect(mode).toBe('mock');
  });

  it('reads all five variables from the supplied environment', () => {
    const config: AppConfig = loadConfig(asProcessEnv({
      PI_MODE: 'sandbox',
      MONGODB_URI: 'mongodb://127.0.0.1:27018/shore-test',
      PI_API_KEY: 'sandbox-only-key',
      PI_BASE_URL: 'https://sandbox-api.minepi.com',
      PORT: '4123',
    }));
    expect(config).toEqual({
      piMode: 'sandbox',
      mongoUri: 'mongodb://127.0.0.1:27018/shore-test',
      piApiKey: 'sandbox-only-key',
      piBaseUrl: 'https://sandbox-api.minepi.com',
      port: 4123,
    });
  });

  it('rejects an invalid PI_MODE', () => {
    expect(() => loadConfig(asProcessEnv({ PI_MODE: 'mainnet' }))).toThrow('Invalid PI_MODE: mainnet');
  });

  it('rejects an invalid PORT', () => {
    expect(() => loadConfig(asProcessEnv({ PORT: 'not-a-port' }))).toThrow('Invalid PORT: not-a-port');
  });
});
