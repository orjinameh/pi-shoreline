import { MongoClient } from 'mongodb';
import { getApiDependencies } from '../../../lib/auth/session';
import { getBootError } from '../../../lib/auth/boot-status';
import { loadConfig } from '../../../lib/config';

export const dynamic = 'force-dynamic';

function schemeOf(uri: string): string {
  const separator = uri.indexOf('://');
  return separator === -1 ? 'missing' : uri.slice(0, separator);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error';
}

/**
 * Sanitized deployment diagnostic. Deliberately never echoes credential values;
 * it reports only modes, schemes and error classes needed to repair a broken boot.
 */
export async function GET(): Promise<Response> {
  let config: ReturnType<typeof loadConfig> | null = null;
  let configError: string | null = null;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    configError = `${error instanceof Error ? error.constructor.name : 'Error'}: ${messageOf(error)}`;
  }

  let mongoUriError: string | null = null;
  if (config !== null) {
    try {
      new MongoClient(config.mongoUri);
    } catch (error) {
      mongoUriError = `${error instanceof Error ? error.constructor.name : 'Error'}: ${messageOf(error)}`;
    }
  }

  let dependenciesReady = true;
  try {
    getApiDependencies();
  } catch {
    dependenciesReady = false;
  }

  const bootError = getBootError();

  return Response.json({
    ok: configError === null && mongoUriError === null && bootError === null && dependenciesReady,
    nodeEnv: process.env.NODE_ENV ?? null,
    piMode: config?.piMode ?? null,
    configError,
    mongoUriScheme: config === null ? null : schemeOf(config.mongoUri),
    mongoUriError,
    piApiKeySet: typeof process.env.PI_API_KEY === 'string' && process.env.PI_API_KEY.length > 0,
    piBaseUrl: config?.piBaseUrl ?? null,
    dependenciesReady,
    bootError,
  });
}
