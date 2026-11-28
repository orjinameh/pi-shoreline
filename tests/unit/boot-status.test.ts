import { describe, expect, it } from 'vitest';
import {
  createFailingDependencies,
  formatBootError,
  getBootError,
  sanitizeBootMessage,
  setBootError,
} from '../../lib/auth/boot-status';

describe('boot diagnostics', () => {
  it('redacts MongoDB connection strings, including credentials', () => {
    const raw =
      'MongoServerSelectionError: connect to mongodb+srv://alice:s3cret@cluster.example.com/db failed';
    expect(sanitizeBootMessage(raw)).toBe(
      'MongoServerSelectionError: connect to mongodb+srv://[redacted] failed',
    );
    expect(sanitizeBootMessage(raw)).not.toContain('s3cret');
  });

  it('formats unknown errors without throwing', () => {
    expect(formatBootError('plain failure')).toBe('plain failure');
    expect(formatBootError(new Error('Invalid PI_MODE: production'))).toBe(
      'Error: Invalid PI_MODE: production',
    );
  });

  it('shares the boot error through globalThis', () => {
    setBootError(new Error('Invalid PI_MODE: production'));
    expect(getBootError()).toBe('Error: Invalid PI_MODE: production');
    expect(
      (globalThis as typeof globalThis & { __piShorelineBootError__?: string }).__piShorelineBootError__,
    ).toBe('Error: Invalid PI_MODE: production');
  });

  it('keeps dependencies callable but rejected with the boot reason', async () => {
    const dependencies = createFailingDependencies('Invalid PI_MODE: production');
    await expect(dependencies.sessionStore.get('token')).rejects.toThrow(
      'Server boot failed: Invalid PI_MODE: production',
    );
    await expect(dependencies.bottleRepository.findState('id')).rejects.toThrow('Server boot failed');
  });
});
