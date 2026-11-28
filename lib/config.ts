export type PiMode = 'sandbox' | 'mock';

export interface AppConfig {
  piMode: PiMode;
  mongoUri: string;
  piApiKey?: string;
  piBaseUrl: string;
  port: number;
}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const rawMode: string = env.PI_MODE ?? (env.NODE_ENV === 'test' ? 'mock' : 'sandbox');
  if (rawMode !== 'sandbox' && rawMode !== 'mock') {
    throw new Error(`Invalid PI_MODE: ${rawMode}`);
  }

  const rawPort: string = env.PORT ?? '3000';
  const port: number = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${rawPort}`);
  }

  const config: AppConfig = {
    piMode: rawMode,
    mongoUri: env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/pi-shoreline',
    piBaseUrl: env.PI_BASE_URL ?? 'https://api.minepi.com',
    port,
  };
  const apiKey: string | undefined = env.PI_API_KEY;
  if (apiKey !== undefined && apiKey !== '') {
    config.piApiKey = apiKey;
  }
  return config;
}
