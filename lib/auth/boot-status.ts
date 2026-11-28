import type { ApiDependencies } from './session';

interface PiShorelineGlobals {
  __piShorelineBootError__?: string | null;
}

// Shared through globalThis for the same reason as API dependencies:
// instrumentation and route bundles do not share module scope in production.
const globals = globalThis as typeof globalThis & PiShorelineGlobals;

const URI_PATTERN = /mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi;

/** Remove connection-string values so diagnostics never expose credentials. */
export function sanitizeBootMessage(value: string): string {
  return value.replace(URI_PATTERN, (match) => match.replace(/:\/\/.*$/, '://[redacted]'));
}

export function formatBootError(error: unknown): string {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return sanitizeBootMessage(raw);
}

export function setBootError(error: unknown): void {
  globals.__piShorelineBootError__ = formatBootError(error);
}

export function getBootError(): string | null {
  return globals.__piShorelineBootError__ ?? null;
}

/**
 * Keeps the server responsive when composition fails, so a health probe can
 * report the exact boot error and public pages remain available. Every API
 * operation that needs real dependencies rejects with the recorded reason.
 */
export function createFailingDependencies(reason: string): ApiDependencies {
  const unreachable = (): Promise<never> =>
    Promise.reject(new Error(`Server boot failed: ${reason}`));

  return {
    piPlatform: {
      verifyAccessToken: () => unreachable(),
      notify: () => unreachable(),
    },
    sessionStore: {
      create: () => unreachable(),
      get: () => unreachable(),
    },
    bottleRepository: {
      insert: () => unreachable(),
      findById: () => unreachable(),
      listForUser: () => unreachable(),
      markOpened: () => unreachable(),
      attachReply: () => unreachable(),
      findState: () => unreachable(),
    },
  };
}
