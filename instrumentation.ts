import type { ApiDependencies } from './lib/auth/session';

export async function register(): Promise<void> {
  // Edge builds compile instrumentation too; keep all server-only modules behind
  // this runtime guard so they are never resolved in the Edge runtime.
  if (process.env.NEXT_RUNTIME !== 'nodejs') {
    return;
  }

  // A positively-guarded block is required: the Edge compiler replaces
  // NEXT_RUNTIME with "edge" and drops this branch (and its imports) entirely.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const [
        { setApiDependencies },
        { loadConfig },
        { createMockRepository },
        { createMongoRepository },
        { createMockPiPlatform },
        { createRealPiPlatform },
        { createMockSessionStore },
        { createMongoSessionStore },
      ] = await Promise.all([
        import('./lib/auth/session'),
        import('./lib/config'),
        import('./lib/bottle/mock-repository'),
        import('./lib/bottle/mongo-repository'),
        import('./lib/pi/mock'),
        import('./lib/pi/real'),
        import('./lib/session/mock-store'),
        import('./lib/session/mongo-store'),
      ]);

      const config = loadConfig(process.env);
      if (config.piMode === 'mock') {
        const dependencies: ApiDependencies = {
          piPlatform: createMockPiPlatform(),
          sessionStore: createMockSessionStore(),
          bottleRepository: createMockRepository([]),
        };
        setApiDependencies(dependencies);
        return;
      }

      const [bottleRepository, sessionStore] = await Promise.all([
        createMongoRepository(config.mongoUri),
        createMongoSessionStore(config.mongoUri),
      ]);
      const dependencies: ApiDependencies = {
        piPlatform: createRealPiPlatform(config),
        sessionStore,
        bottleRepository,
      };
      setApiDependencies(dependencies);
    } catch (error) {
      // Never let a bad deployment configuration take down the whole server:
      // record a sanitized reason and expose it through /api/health instead.
      const [{ setBootError, getBootError, createFailingDependencies }, { setApiDependencies }] =
        await Promise.all([import('./lib/auth/boot-status'), import('./lib/auth/session')]);
      setBootError(error);
      const reason = getBootError() ?? 'unknown boot error';
      setApiDependencies(createFailingDependencies(reason));
      console.error(`[pi-shoreline] boot failed: ${reason}`);
    }
  }
}
