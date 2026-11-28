import { setApiDependencies } from './lib/auth/session';
import { createMockRepository } from './lib/bottle/mock-repository';
import { createMongoRepository } from './lib/bottle/mongo-repository';
import { loadConfig } from './lib/config';
import { createMockPiPlatform } from './lib/pi/mock';
import { createRealPiPlatform } from './lib/pi/real';
import { createMockSessionStore } from './lib/session/mock-store';
import { createMongoSessionStore } from './lib/session/mongo-store';

export async function register(): Promise<void> {
  const config = loadConfig(process.env);
  if (config.piMode === 'mock') {
    setApiDependencies({
      piPlatform: createMockPiPlatform(),
      sessionStore: createMockSessionStore(),
      bottleRepository: createMockRepository([]),
    });
    return;
  }

  const [bottleRepository, sessionStore] = await Promise.all([
    createMongoRepository(config.mongoUri),
    createMongoSessionStore(config.mongoUri),
  ]);
  setApiDependencies({
    piPlatform: createRealPiPlatform(config),
    sessionStore,
    bottleRepository,
  });
}
