# Foundation Implementation Plan

**Goal:** Establish the strict-typed Next.js scaffold and the four shared boundaries (config, bottle repository, Pi platform adapter, session store) plus mechanical conformance checks that the domain, UI and ship subsystems build on.

**Architecture:** Foundation owns process configuration, the MongoDB connection boundary, the Pi platform boundary and the session boundary; downstream plans import only the §6 contracts and never touch drivers, `fetch`, or token parsing directly. Sandbox is the production default, `PI_MODE=mock` plus `tests/fixtures/bottles.json` drives every offline gate, and notification failures are values (`{ delivered: false, error }`) rather than exceptions so a send or reply can never be failed by Notification Center. Each task is independently testable and commits exactly its declared file list.

**Tech Stack:** Node ≥20, TypeScript strict/ESM, Next.js ^15.1 (App Router), React ^19, mongodb ^6.12, mongodb-memory-server ^10.1, Zod ^3.23, Vitest ^2.1, Playwright ^1.49, framer-motion ^11.15

**Source spec:** docs/superpowers/specs/2026-11-28-pi-shoreline-design.md

---

### Task 1.1: Scaffold Next.js app, strict TS and test scripts

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `playwright.config.ts`
- Create: `.env.example`
- Create: `.gitignore`
- Create: `app/layout.tsx`
- Create: `app/globals.css`
- Create: `app/page.tsx`

**Effort:** low
**Model tier:** fast
**Provides:** `test:unit`, `test:e2e`, `typecheck`
**Requires:** (none)

- [ ] **Step 1: Create the package manifest, configs and minimal app shell (without `tsconfig.json`)**

  `package.json`:

  ```json
  {
    "name": "pi-shoreline",
    "version": "0.1.0",
    "private": true,
    "type": "module",
    "engines": {
      "node": ">=20"
    },
    "scripts": {
      "dev": "next dev",
      "build": "next build",
      "start": "next start",
      "test:unit": "vitest run",
      "test:e2e": "playwright test",
      "typecheck": "tsc --noEmit",
      "check:readme": "node scripts/check-readme.mjs",
      "check:human-gates": "node scripts/check-human-gates.mjs",
      "check:registration": "node scripts/check-registration.mjs",
      "check:deploy": "node scripts/check-deploy.mjs",
      "check:submission": "node scripts/check-submission.mjs"
    },
    "dependencies": {
      "framer-motion": "^11.15.0",
      "mongodb": "^6.12.0",
      "next": "^15.1.0",
      "react": "^19.0.0",
      "react-dom": "^19.0.0",
      "zod": "^3.23.0"
    },
    "devDependencies": {
      "@playwright/test": "^1.49.0",
      "@types/node": "^20.17.0",
      "@types/react": "^19.0.0",
      "@types/react-dom": "^19.0.0",
      "mongodb-memory-server": "^10.1.0",
      "typescript": "^5.7.0",
      "vitest": "^2.1.0"
    }
  }
  ```

  `vitest.config.ts`:

  ```ts
  import { defineConfig } from 'vitest/config';

  export default defineConfig({
    test: {
      environment: 'node',
      include: ['tests/unit/**/*.test.ts'],
      clearMocks: true,
      testTimeout: 30_000,
    },
  });
  ```

  `playwright.config.ts`:

  ```ts
  import { defineConfig, devices } from '@playwright/test';

  export default defineConfig({
    testDir: './tests/e2e',
    fullyParallel: true,
    forbidOnly: true,
    retries: process.env.CI === 'true' ? 1 : 0,
    reporter: 'list',
    use: {
      baseURL: 'http://127.0.0.1:3000',
      trace: 'on-first-retry',
      ...devices['Desktop Chrome'],
    },
    webServer: {
      command: 'npm run dev -- --hostname 127.0.0.1 --port 3000',
      url: 'http://127.0.0.1:3000',
      reuseExistingServer: process.env.CI === undefined,
      timeout: 120_000,
    },
  });
  ```

  `.env.example` (env var NAMES and non-secret defaults only; secret names are left empty):

  ```dotenv
  # Copy to .env.local for local runs. Never commit a filled-in secret.
  PI_MODE=sandbox
  MONGODB_URI=mongodb://127.0.0.1:27017/pi-shoreline
  PI_API_KEY=
  PI_BASE_URL=https://api.minepi.com
  PORT=3000
  ```

  `.gitignore`:

  ```gitignore
  node_modules/
  .next/
  .env
  .env.local
  .env.*.local
  coverage/
  playwright-report/
  test-results/
  *.tsbuildinfo
  ```

  `app/layout.tsx`:

  ```tsx
  import type { Metadata } from 'next';
  import type * as React from 'react';
  import './globals.css';

  export const metadata: Metadata = {
    title: 'Pi Shoreline',
    description: 'A durable reply bottle for verified Pioneers',
  };

  export default function RootLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
    return (
      <html lang="en">
        <body>{children}</body>
      </html>
    );
  }
  ```

  `app/globals.css`:

  ```css
  :root {
    color-scheme: light;
    font-family: system-ui, sans-serif;
  }

  body {
    margin: 0;
    min-height: 100vh;
    background: #f4f7f6;
    color: #16231f;
  }

  main {
    margin: 0 auto;
    max-width: 56rem;
    padding: 3rem 1.5rem;
  }
  ```

  `app/page.tsx` (the minimal shell Task 3.1 replaces):

  ```tsx
  import type * as React from 'react';

  export default function Home(): React.JSX.Element {
    return (
      <main>
        <h1>Pi Shoreline</h1>
        <p>A durable reply bottle for verified Pioneers.</p>
      </main>
    );
  }
  ```

- [ ] **Step 2: Install the pinned dependency set**

  Run: `npm install --no-audit --no-fund`
  Expected: exit code 0; `node_modules/.bin/tsc` and `node_modules/.bin/vitest` exist (npm may create an incidental `package-lock.json`, which the kernel stages as a lockfile)

- [ ] **Step 3: Confirm the typecheck gate fails without strict TS config**

  Run: `npm run typecheck`
  Expected: FAIL — TypeScript prints its help/TS5058 because `tsconfig.json` does not exist yet

- [ ] **Step 4: Add the strict TypeScript configuration**

  `tsconfig.json`:

  ```json
  {
    "compilerOptions": {
      "target": "ES2022",
      "lib": ["dom", "dom.iterable", "ES2022"],
      "allowJs": false,
      "skipLibCheck": true,
      "strict": true,
      "noEmit": true,
      "incremental": false,
      "esModuleInterop": true,
      "module": "ESNext",
      "moduleResolution": "Bundler",
      "resolveJsonModule": true,
      "isolatedModules": true,
      "jsx": "react-jsx",
      "types": ["node", "react", "react-dom"]
    },
    "include": [
      "app/**/*.ts",
      "app/**/*.tsx",
      "lib/**/*.ts",
      "components/**/*.tsx",
      "tests/**/*.ts",
      "vitest.config.ts",
      "playwright.config.ts"
    ],
    "exclude": ["node_modules", ".next"]
  }
  ```

- [ ] **Step 5: Gate — strict typecheck**

  Run: `npm run typecheck`
  Expected: PASS

- [ ] **Step 6: Commit (kernel-performed — no agent runs this)**

  Message: `chore: scaffold Next.js app with strict TypeScript and test scripts`

---

### Task 1.2: Config loader and Pi SDK script loader

**Files:**
- Create: `lib/config.ts`
- Create: `components/PiSdkLoader.tsx`
- Test: `tests/unit/config.test.ts`

**Depends on:** Task 1.1
**Effort:** medium
**Model tier:** standard
**Provides:** `function loadConfig(env: NodeJS.ProcessEnv): AppConfig`, `interface AppConfig { piMode: PiMode; mongoUri: string; piApiKey?: string; piBaseUrl: string; port: number }`, `function PiSdkLoader(): JSX.Element`
**Requires:** `test:unit`

- [ ] **Step 1: Write the failing config tests**

  `tests/unit/config.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  // Provider contract from Task 1.2: function loadConfig(env: NodeJS.ProcessEnv): AppConfig
  import { loadConfig, type AppConfig, type PiMode } from '../../lib/config';

  describe('loadConfig', () => {
    it('defaults to sandbox, local MongoDB, the public Pi base URL and port 3000', () => {
      const config: AppConfig = loadConfig({});
      expect(config.piMode).toBe('sandbox');
      expect(config.mongoUri).toBe('mongodb://127.0.0.1:27017/pi-shoreline');
      expect(config.piBaseUrl).toBe('https://api.minepi.com');
      expect(config.port).toBe(3000);
      expect(config.piApiKey).toBeUndefined();
    });

    it('defaults to mock when NODE_ENV is test', () => {
      const config: AppConfig = loadConfig({ NODE_ENV: 'test' });
      const mode: PiMode = config.piMode;
      expect(mode).toBe('mock');
    });

    it('reads all five variables from the supplied environment', () => {
      const config: AppConfig = loadConfig({
        PI_MODE: 'sandbox',
        MONGODB_URI: 'mongodb://127.0.0.1:27018/shore-test',
        PI_API_KEY: 'sandbox-only-key',
        PI_BASE_URL: 'https://sandbox-api.minepi.com',
        PORT: '4123',
      });
      expect(config).toEqual({
        piMode: 'sandbox',
        mongoUri: 'mongodb://127.0.0.1:27018/shore-test',
        piApiKey: 'sandbox-only-key',
        piBaseUrl: 'https://sandbox-api.minepi.com',
        port: 4123,
      });
    });

    it('rejects an invalid PI_MODE', () => {
      expect(() => loadConfig({ PI_MODE: 'mainnet' })).toThrow('Invalid PI_MODE: mainnet');
    });

    it('rejects an invalid PORT', () => {
      expect(() => loadConfig({ PORT: 'not-a-port' })).toThrow('Invalid PORT: not-a-port');
    });
  });
  ```

- [ ] **Step 2: Confirm the tests fail before implementation**

  Run: `npm run test:unit -- tests/unit/config.test.ts`
  Expected: FAIL — `Failed to resolve import "../../lib/config"` (the module does not exist yet)

- [ ] **Step 3: Implement the config loader**

  `lib/config.ts`:

  ```ts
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
  ```

- [ ] **Step 4: Implement the typed Pi SDK script loader**

  `components/PiSdkLoader.tsx`:

  ```tsx
  import Script from 'next/script';
  import type * as React from 'react';

  declare global {
    interface Window {
      Pi?: {
        init: (options: { version: string; sandbox: boolean }) => void;
      };
    }
  }

  export function PiSdkLoader(): React.JSX.Element {
    const initialise = (): void => {
      window.Pi?.init({ version: '2.0', sandbox: true });
    };
    return (
      <Script
        src="https://sdk.minepi.com/pi-sdk.js"
        strategy="afterInteractive"
        onLoad={initialise}
      />
    );
  }
  ```

- [ ] **Step 5: Gate — config unit tests**

  Run: `npx vitest run tests/unit/config.test.ts`
  Expected: PASS

- [ ] **Step 6: Commit (kernel-performed — no agent runs this)**

  Message: `feat(foundation): add config loader and Pi SDK script loader`

---

### Task 1.3: Bottle types, MongoDB repository, mock repository and fixtures

**Files:**
- Create: `lib/bottle/types.ts`
- Create: `lib/bottle/repository.ts`
- Create: `lib/bottle/mongo-repository.ts`
- Create: `lib/bottle/mock-repository.ts`
- Create: `tests/fixtures/bottles.json`
- Test: `tests/unit/repository.test.ts`

**Depends on:** Task 1.1, Task 1.2
**Effort:** high
**Model tier:** standard
**Provides:** `type BottleStatus = 'sent' | 'opened' | 'replied';`, `interface BottleReply { text: string; authorUid: string; authorUsername: string; createdAt: string }`, `interface BottleRecord { id: string; senderUid: string; senderUsername: string; recipientUid: string; note: string; status: BottleStatus; createdAt: string; openedAt: string | null; reply: BottleReply | null; replyBottleId: string | null; replyToId: string | null; }`, `interface NewBottleInput { senderUid: string; senderUsername: string; recipientUid: string; note: string; replyToId?: string | null }`, `interface BottleState { status: BottleStatus; reply: BottleReply | null; replyBottleId: string | null; updatedAt: string }`, `interface BottleRepository { insert(input: NewBottleInput): Promise<BottleRecord>; findById(id: string): Promise<BottleRecord | null>; listForUser(uid: string): Promise<BottleRecord[]>; markOpened(id: string, at: string): Promise<BottleRecord | null>; attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>; findState(id: string): Promise<BottleState | null>; }`, `function createMongoRepository(uri: string): Promise<BottleRepository>`, `function createMockRepository(seed: BottleRecord[]): BottleRepository`, `tests/fixtures/bottles.json`
**Requires:** `function loadConfig(env: NodeJS.ProcessEnv): AppConfig`, `test:unit`

- [ ] **Step 1: Write the failing repository tests and the five-state fixture**

  `tests/fixtures/bottles.json`:

  ```json
  [
    {
      "id": "bottle-guest-shore-1",
      "senderUid": "pioneer-sender",
      "senderUsername": "verified-sender.pi",
      "recipientUid": "pioneer-recipient",
      "note": "The shore is public; this note is not.",
      "status": "sent",
      "createdAt": "2026-11-28T09:00:00.000Z",
      "openedAt": null,
      "reply": null,
      "replyBottleId": null,
      "replyToId": null
    },
    {
      "id": "bottle-sent-1",
      "senderUid": "pioneer-sender",
      "senderUsername": "verified-sender.pi",
      "recipientUid": "pioneer-recipient",
      "note": "Compose to sent: waiting to be opened.",
      "status": "sent",
      "createdAt": "2026-11-28T09:05:00.000Z",
      "openedAt": null,
      "reply": null,
      "replyBottleId": null,
      "replyToId": null
    },
    {
      "id": "bottle-opened-1",
      "senderUid": "pioneer-recipient",
      "senderUsername": "verified-recipient.pi",
      "recipientUid": "pioneer-sender",
      "note": "Opened by the recipient; reply still pending.",
      "status": "opened",
      "createdAt": "2026-11-28T09:10:00.000Z",
      "openedAt": "2026-11-28T09:12:00.000Z",
      "reply": null,
      "replyBottleId": null,
      "replyToId": null
    },
    {
      "id": "bottle-replied-1",
      "senderUid": "pioneer-sender",
      "senderUsername": "verified-sender.pi",
      "recipientUid": "pioneer-recipient",
      "note": "Sender return: the reply really came back.",
      "status": "replied",
      "createdAt": "2026-11-28T09:15:00.000Z",
      "openedAt": "2026-11-28T09:16:00.000Z",
      "reply": {
        "text": "It landed, and I kept it.",
        "authorUid": "pioneer-recipient",
        "authorUsername": "verified-recipient.pi",
        "createdAt": "2026-11-28T09:18:00.000Z"
      },
      "replyBottleId": "bottle-reply-bottle-1",
      "replyToId": null
    },
    {
      "id": "bottle-reply-bottle-1",
      "senderUid": "pioneer-recipient",
      "senderUsername": "verified-recipient.pi",
      "recipientUid": "pioneer-sender",
      "note": "Repeat loop: this new bottle can be replied to again.",
      "status": "sent",
      "createdAt": "2026-11-28T09:18:00.000Z",
      "openedAt": null,
      "reply": null,
      "replyBottleId": null,
      "replyToId": "bottle-replied-1"
    }
  ]
  ```

  `tests/unit/repository.test.ts`:

  ```ts
  import { afterAll, beforeAll, describe, expect, it } from 'vitest';
  import { MongoMemoryServer } from 'mongodb-memory-server';
  // Provider contract from Task 1.2: function loadConfig(env: NodeJS.ProcessEnv): AppConfig
  import { loadConfig, type AppConfig } from '../../lib/config';
  import { createMongoRepository, closeMongoRepository } from '../../lib/bottle/mongo-repository';
  import { createMockRepository } from '../../lib/bottle/mock-repository';
  import type { BottleRecord, BottleReply, BottleRepository, BottleState, NewBottleInput } from '../../lib/bottle/types';
  import fixtureData from '../fixtures/bottles.json';

  const config: AppConfig = loadConfig({ NODE_ENV: 'test' });
  const seed: BottleRecord[] = fixtureData as unknown as BottleRecord[];
  const sender: NewBottleInput = {
    senderUid: 'pioneer-sender',
    senderUsername: 'verified-sender.pi',
    recipientUid: 'pioneer-recipient',
    note: 'Hello from the shore',
  };
  const reply: BottleReply = {
    text: 'It landed!',
    authorUid: 'pioneer-recipient',
    authorUsername: 'verified-recipient.pi',
    createdAt: '2026-11-28T12:00:00.000Z',
  };

  let mongo: MongoMemoryServer;
  let repo: BottleRepository;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    repo = await createMongoRepository(mongo.getUri());
  }, 120_000);

  afterAll(async () => {
    if (repo !== undefined) await closeMongoRepository(repo);
    if (mongo !== undefined) await mongo.stop();
  });

  describe('Mongo BottleRepository', () => {
    it('inserts with a hex ObjectId and finds by id', async () => {
      const inserted = await repo.insert(sender);
      expect(inserted.id).toMatch(/^[0-9a-f]{24}$/);
      expect(inserted.status).toBe('sent');
      expect(inserted.openedAt).toBeNull();
      expect(inserted.reply).toBeNull();
      expect(inserted.replyBottleId).toBeNull();
      expect(inserted.replyToId).toBeNull();
      expect(await repo.findById(inserted.id)).toEqual(inserted);
      expect(await repo.findById('not-an-object-id')).toBeNull();
    });

    it('lists bottles where the uid is sender or recipient', async () => {
      const inserted = await repo.insert(sender);
      const asSender = await repo.listForUser('pioneer-sender');
      const asRecipient = await repo.listForUser('pioneer-recipient');
      expect(asSender.map((bottle) => bottle.id)).toContain(inserted.id);
      expect(asRecipient.map((bottle) => bottle.id)).toContain(inserted.id);
      expect(await repo.listForUser('unknown-pioneer')).toEqual([]);
    });

    it('marks opened, attaches a reply and exposes only minimal state', async () => {
      const inserted = await repo.insert(sender);
      const opened = await repo.markOpened(inserted.id, '2026-11-28T11:00:00.000Z');
      expect(opened?.status).toBe('opened');
      expect(opened?.openedAt).toBe('2026-11-28T11:00:00.000Z');
      const replied = await repo.attachReply(inserted.id, reply, 'reply-bottle-id');
      expect(replied?.status).toBe('replied');
      expect(replied?.reply).toEqual(reply);
      expect(replied?.replyBottleId).toBe('reply-bottle-id');
      const state: BottleState | null = await repo.findState(inserted.id);
      expect(Object.keys(state ?? {}).sort()).toEqual(['reply', 'replyBottleId', 'status', 'updatedAt']);
      expect(state?.status).toBe('replied');
      expect(state?.reply?.authorUsername).toBe('verified-recipient.pi');
      expect(await repo.findState('not-an-object-id')).toBeNull();
    });

    it('resolves mock mode from the shared config under test', () => {
      expect(config.piMode).toBe('mock');
    });
  });

  describe('mock BottleRepository', () => {
    it('mirrors the Mongo interface over a private copy of the fixtures', async () => {
      const mock: BottleRepository = createMockRepository(seed);
      const inserted = await mock.insert(sender);
      expect(inserted.id).toMatch(/^mock-bottle-\d+$/);
      expect(inserted.status).toBe('sent');
      expect((await mock.findById(inserted.id))?.note).toBe('Hello from the shore');
      expect((await mock.listForUser('pioneer-sender')).some((bottle) => bottle.id === inserted.id)).toBe(true);
      expect((await mock.markOpened(inserted.id, '2026-11-28T11:00:00.000Z'))?.status).toBe('opened');
      expect((await mock.attachReply(inserted.id, reply, 'reply-bottle-id'))?.status).toBe('replied');
      expect((await mock.findState(inserted.id))?.reply).toEqual(reply);
      expect(seed.some((bottle) => bottle.id === inserted.id)).toBe(false);
    });

    it('seeds all five UI states, including a replied bottle with a verified username', async () => {
      const mock: BottleRepository = createMockRepository(seed);
      const ids = seed.map((bottle) => bottle.id);
      expect(ids).toContain('bottle-guest-shore-1');
      expect(ids).toContain('bottle-sent-1');
      expect(ids).toContain('bottle-opened-1');
      expect(ids).toContain('bottle-replied-1');
      expect(ids).toContain('bottle-reply-bottle-1');
      const replied = await mock.findById('bottle-replied-1');
      expect(replied?.status).toBe('replied');
      expect(replied?.reply?.authorUid).toBe('pioneer-recipient');
      expect(replied?.reply?.authorUsername).toBe('verified-recipient.pi');
      expect(replied?.replyBottleId).toBe('bottle-reply-bottle-1');
    });
  });
  ```

- [ ] **Step 2: Confirm the tests fail before implementation**

  Run: `npm run test:unit -- tests/unit/repository.test.ts`
  Expected: FAIL — `Failed to resolve import "../../lib/bottle/types"`

- [ ] **Step 3: Define the canonical bottle types**

  `lib/bottle/types.ts`:

  ```ts
  export type BottleStatus = 'sent' | 'opened' | 'replied';

  export interface BottleReply {
    text: string;
    authorUid: string;
    authorUsername: string;
    createdAt: string;
  }

  export interface BottleRecord {
    id: string;
    senderUid: string;
    senderUsername: string;
    recipientUid: string;
    note: string;
    status: BottleStatus;
    createdAt: string;
    openedAt: string | null;
    reply: BottleReply | null;
    replyBottleId: string | null;
    replyToId: string | null;
  }

  export interface NewBottleInput {
    senderUid: string;
    senderUsername: string;
    recipientUid: string;
    note: string;
    replyToId?: string | null;
  }

  export interface BottleState {
    status: BottleStatus;
    reply: BottleReply | null;
    replyBottleId: string | null;
    updatedAt: string;
  }
  ```

  `lib/bottle/repository.ts`:

  ```ts
  import type { BottleRecord, BottleReply, BottleState, NewBottleInput } from './types';

  export interface BottleRepository {
    insert(input: NewBottleInput): Promise<BottleRecord>;
    findById(id: string): Promise<BottleRecord | null>;
    listForUser(uid: string): Promise<BottleRecord[]>;
    markOpened(id: string, at: string): Promise<BottleRecord | null>;
    attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null>;
    findState(id: string): Promise<BottleState | null>;
  }
  ```

- [ ] **Step 4: Implement the MongoDB repository on the `bottles` collection**

  `lib/bottle/mongo-repository.ts`:

  ```ts
  import { MongoClient, ObjectId, type Collection } from 'mongodb';
  import type { BottleRepository } from './repository';
  import type { BottleRecord, BottleReply, BottleState, NewBottleInput } from './types';

  type BottleDocument = Omit<BottleRecord, 'id'> & { _id: ObjectId };

  export interface MongoBottleRepository extends BottleRepository {
    client: MongoClient;
  }

  function toRecord(document: BottleDocument | null): BottleRecord | null {
    if (document === null) return null;
    return {
      id: document._id.toHexString(),
      senderUid: document.senderUid,
      senderUsername: document.senderUsername,
      recipientUid: document.recipientUid,
      note: document.note,
      status: document.status,
      createdAt: document.createdAt,
      openedAt: document.openedAt,
      reply: document.reply,
      replyBottleId: document.replyBottleId,
      replyToId: document.replyToId,
    };
  }

  export async function createMongoRepository(uri: string): Promise<BottleRepository> {
    const client = new MongoClient(uri);
    await client.connect();
    const collection: Collection<BottleDocument> = client.db('pi-shoreline').collection<BottleDocument>('bottles');

    const repository: MongoBottleRepository = {
      client,

      async insert(input: NewBottleInput): Promise<BottleRecord> {
        const document: BottleDocument = {
          _id: new ObjectId(),
          senderUid: input.senderUid,
          senderUsername: input.senderUsername,
          recipientUid: input.recipientUid,
          note: input.note,
          status: 'sent',
          createdAt: new Date().toISOString(),
          openedAt: null,
          reply: null,
          replyBottleId: null,
          replyToId: input.replyToId ?? null,
        };
        await collection.insertOne(document);
        const inserted = toRecord(document);
        if (inserted === null) throw new Error('Bottle insert returned no record');
        return inserted;
      },

      async findById(id: string): Promise<BottleRecord | null> {
        if (!ObjectId.isValid(id)) return null;
        return toRecord(await collection.findOne({ _id: new ObjectId(id) }));
      },

      async listForUser(uid: string): Promise<BottleRecord[]> {
        const documents = await collection
          .find({ $or: [{ senderUid: uid }, { recipientUid: uid }] })
          .sort({ _id: -1 })
          .toArray();
        return documents
          .map((document) => toRecord(document))
          .filter((record): record is BottleRecord => record !== null);
      },

      async markOpened(id: string, at: string): Promise<BottleRecord | null> {
        if (!ObjectId.isValid(id)) return null;
        return toRecord(
          await collection.findOneAndUpdate(
            { _id: new ObjectId(id) },
            { $set: { status: 'opened', openedAt: at } },
            { returnDocument: 'after' },
          ),
        );
      },

      async attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null> {
        if (!ObjectId.isValid(id)) return null;
        return toRecord(
          await collection.findOneAndUpdate(
            { _id: new ObjectId(id) },
            { $set: { status: 'replied', reply, replyBottleId } },
            { returnDocument: 'after' },
          ),
        );
      },

      async findState(id: string): Promise<BottleState | null> {
        if (!ObjectId.isValid(id)) return null;
        const record = toRecord(await collection.findOne({ _id: new ObjectId(id) }));
        if (record === null) return null;
        return {
          status: record.status,
          reply: record.reply,
          replyBottleId: record.replyBottleId,
          updatedAt: record.reply?.createdAt ?? record.openedAt ?? record.createdAt,
        };
      },
    };
    return repository;
  }

  export async function closeMongoRepository(repository: BottleRepository): Promise<void> {
    if ('client' in repository) {
      await (repository as MongoBottleRepository).client.close();
    }
  }
  ```

- [ ] **Step 5: Implement the in-memory repository with identical behaviour**

  `lib/bottle/mock-repository.ts`:

  ```ts
  import type { BottleRepository } from './repository';
  import type { BottleRecord, BottleReply, BottleState, NewBottleInput } from './types';

  export function createMockRepository(seed: BottleRecord[]): BottleRepository {
    const records: BottleRecord[] = seed.map((bottle) => ({
      ...bottle,
      reply: bottle.reply === null ? null : { ...bottle.reply },
    }));
    let counter = seed.length + 1;
    const nextId = (): string => `mock-bottle-${counter++}`;
    const copy = (record: BottleRecord): BottleRecord => ({
      ...record,
      reply: record.reply === null ? null : { ...record.reply },
    });

    return {
      async insert(input: NewBottleInput): Promise<BottleRecord> {
        const record: BottleRecord = {
          id: nextId(),
          senderUid: input.senderUid,
          senderUsername: input.senderUsername,
          recipientUid: input.recipientUid,
          note: input.note,
          status: 'sent',
          createdAt: new Date().toISOString(),
          openedAt: null,
          reply: null,
          replyBottleId: null,
          replyToId: input.replyToId ?? null,
        };
        records.push(record);
        return copy(record);
      },

      async findById(id: string): Promise<BottleRecord | null> {
        const found = records.find((record) => record.id === id);
        return found === undefined ? null : copy(found);
      },

      async listForUser(uid: string): Promise<BottleRecord[]> {
        return records
          .filter((record) => record.senderUid === uid || record.recipientUid === uid)
          .map((record) => copy(record));
      },

      async markOpened(id: string, at: string): Promise<BottleRecord | null> {
        const found = records.find((record) => record.id === id);
        if (found === undefined) return null;
        found.status = 'opened';
        found.openedAt = at;
        return copy(found);
      },

      async attachReply(id: string, reply: BottleReply, replyBottleId: string): Promise<BottleRecord | null> {
        const found = records.find((record) => record.id === id);
        if (found === undefined) return null;
        found.status = 'replied';
        found.reply = { ...reply };
        found.replyBottleId = replyBottleId;
        return copy(found);
      },

      async findState(id: string): Promise<BottleState | null> {
        const found = records.find((record) => record.id === id);
        if (found === undefined) return null;
        return {
          status: found.status,
          reply: found.reply === null ? null : { ...found.reply },
          replyBottleId: found.replyBottleId,
          updatedAt: found.reply?.createdAt ?? found.openedAt ?? found.createdAt,
        };
      },
    };
  }
  ```

- [ ] **Step 6: Gate — repository unit tests**

  Run: `npx vitest run tests/unit/repository.test.ts`
  Expected: PASS

- [ ] **Step 7: Commit (kernel-performed — no agent runs this)**

  Message: `feat(foundation): add durable bottle repository and mock fixtures`

---

### Task 1.4: Pi platform adapter and session store

**Files:**
- Create: `lib/pi/platform.ts`
- Create: `lib/pi/real.ts`
- Create: `lib/pi/mock.ts`
- Create: `lib/session/types.ts`
- Create: `lib/session/mongo-store.ts`
- Create: `lib/session/mock-store.ts`
- Test: `tests/unit/pi-platform.test.ts`

**Depends on:** Task 1.1, Task 1.2
**Effort:** high
**Model tier:** top
**Provides:** `interface PiIdentity { uid: string; username: string }`, `interface NotifyInput { userUid: string; title: string; body: string; subroute: string }`, `interface NotifyResult { delivered: boolean; error?: string }`, `interface PiPlatform { verifyAccessToken(accessToken: string): Promise<PiIdentity>; notify(input: NotifyInput): Promise<NotifyResult>; }`, `function createRealPiPlatform(config: AppConfig): PiPlatform`, `function createMockPiPlatform(): PiPlatform`, `interface SessionRecord { token: string; uid: string; username: string; expiresAt: string }`, `interface SessionStore { create(identity: PiIdentity): Promise<SessionRecord>; get(token: string): Promise<SessionRecord | null>; }`, `function createMongoSessionStore(uri: string): Promise<SessionStore>`, `function createMockSessionStore(): SessionStore`
**Requires:** `function loadConfig(env: NodeJS.ProcessEnv): AppConfig`, `test:unit`

- [ ] **Step 1: Write the failing Pi-adapter and session-store tests**

  `tests/unit/pi-platform.test.ts`:

  ```ts
  import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
  import { MongoMemoryServer } from 'mongodb-memory-server';
  // Provider contract from Task 1.2: function loadConfig(env: NodeJS.ProcessEnv): AppConfig
  import { loadConfig, type AppConfig } from '../../lib/config';
  import type { NotifyInput, NotifyResult, PiIdentity, PiPlatform } from '../../lib/pi/platform';
  import { createRealPiPlatform } from '../../lib/pi/real';
  import { createMockPiPlatform, mockTokenFor } from '../../lib/pi/mock';
  import type { SessionRecord, SessionStore } from '../../lib/session/types';
  import { createMongoSessionStore, closeMongoSessionStore } from '../../lib/session/mongo-store';
  import { createMockSessionStore } from '../../lib/session/mock-store';

  const config: AppConfig = loadConfig({
    PI_MODE: 'sandbox',
    PI_API_KEY: 'sandbox-only-key',
    NODE_ENV: 'test',
  });

  function stubFetch(
    implementation: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
  ) {
    const fetchMock = vi.fn(implementation);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  const notifyInput: NotifyInput = {
    userUid: 'pioneer-recipient',
    title: 'A bottle landed',
    body: 'Open your shoreline',
    subroute: '/bottle/bottle-sent-1',
  };

  let mongo: MongoMemoryServer;
  let mongoStore: SessionStore;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    mongoStore = await createMongoSessionStore(mongo.getUri());
  }, 120_000);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    if (mongoStore !== undefined) await closeMongoSessionStore(mongoStore);
    if (mongo !== undefined) await mongo.stop();
  });

  describe('real PiPlatform', () => {
    it('verifies an access token with GET /v2/me and a Bearer header', async () => {
      const fetchMock = stubFetch(async () =>
        new Response(JSON.stringify({ uid: 'pioneer-sender', username: 'verified-sender.pi' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      const platform: PiPlatform = createRealPiPlatform(config);
      const identity: PiIdentity = await platform.verifyAccessToken('token-from-pi');
      expect(identity).toEqual({ uid: 'pioneer-sender', username: 'verified-sender.pi' });
      const call = fetchMock.mock.calls[0];
      if (call === undefined) throw new Error('fetch was not called');
      expect(String(call[0])).toBe('https://api.minepi.com/v2/me');
      expect(call[1]?.method).toBe('GET');
      const headers = (call[1]?.headers ?? {}) as unknown as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer token-from-pi');
    });

    it('throws on a non-2xx response or missing identity fields', async () => {
      const platform: PiPlatform = createRealPiPlatform(config);
      stubFetch(async () => new Response('{}', { status: 401 }));
      await expect(platform.verifyAccessToken('bad')).rejects.toThrow('status 401');
      stubFetch(async () => new Response(JSON.stringify({ uid: 'only-uid' }), { status: 200 }));
      await expect(platform.verifyAccessToken('bad')).rejects.toThrow('missing uid or username');
    });

    it('posts the notification payload with a Key header', async () => {
      const fetchMock = stubFetch(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
      const platform: PiPlatform = createRealPiPlatform(config);
      const result: NotifyResult = await platform.notify(notifyInput);
      expect(result).toEqual({ delivered: true });
      const call = fetchMock.mock.calls[0];
      if (call === undefined) throw new Error('fetch was not called');
      expect(String(call[0])).toBe('https://api.minepi.com/v2/in_app_notifications/notify');
      expect(call[1]?.method).toBe('POST');
      const headers = (call[1]?.headers ?? {}) as unknown as Record<string, string>;
      expect(headers.Authorization).toBe('Key sandbox-only-key');
      const body = JSON.parse(String(call[1]?.body)) as unknown as {
        notifications: Array<{ title: string; body: string; user_uid: string; subroute: string }>;
      };
      expect(body).toEqual({
        notifications: [
          {
            title: 'A bottle landed',
            body: 'Open your shoreline',
            user_uid: 'pioneer-recipient',
            subroute: '/bottle/bottle-sent-1',
          },
        ],
      });
    });

    it('returns a delivery failure value instead of throwing', async () => {
      const platform: PiPlatform = createRealPiPlatform(config);
      stubFetch(async () => new Response('unavailable', { status: 503 }));
      const rejected: NotifyResult = await platform.notify(notifyInput);
      expect(rejected.delivered).toBe(false);
      expect(rejected.error).toContain('503');
      stubFetch(async () => {
        throw new Error('offline');
      });
      expect(await platform.notify(notifyInput)).toEqual({ delivered: false, error: 'offline' });
      expect(await platform.notify({ ...notifyInput, subroute: 'bottle/1' })).toEqual({
        delivered: false,
        error: 'subroute must start with /',
      });
    });
  });

  describe('mock PiPlatform', () => {
    it('uses deterministic fixture identities and never calls the network', async () => {
      const fetchMock = stubFetch(async () => {
        throw new Error('network is forbidden in mock mode');
      });
      const platform: PiPlatform = createMockPiPlatform();
      expect(await platform.verifyAccessToken(mockTokenFor('pioneer-sender'))).toEqual({
        uid: 'pioneer-sender',
        username: 'verified-sender.pi',
      });
      expect(await platform.verifyAccessToken(mockTokenFor('pioneer-recipient'))).toEqual({
        uid: 'pioneer-recipient',
        username: 'verified-recipient.pi',
      });
      expect(await platform.notify(notifyInput)).toEqual({ delivered: true });
      expect(fetchMock.mock.calls).toHaveLength(0);
    });
  });

  describe('session stores', () => {
    const identity: PiIdentity = { uid: 'pioneer-sender', username: 'verified-sender.pi' };

    it('creates and reads a 32-byte-hex, seven-day token in the mock store', async () => {
      const store: SessionStore = createMockSessionStore();
      const created: SessionRecord = await store.create(identity);
      expect(created.token).toMatch(/^[0-9a-f]{64}$/);
      expect(Date.parse(created.expiresAt) - Date.now()).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);
      expect(Date.parse(created.expiresAt) - Date.now()).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);
      expect(await store.get(created.token)).toEqual(created);
      expect(await store.get('missing-token')).toBeNull();
    });

    it('creates and reads a 32-byte-hex, seven-day token in MongoDB', async () => {
      const first: SessionRecord = await mongoStore.create(identity);
      const second: SessionRecord = await mongoStore.create(identity);
      expect(first.token).toMatch(/^[0-9a-f]{64}$/);
      expect(second.token).not.toBe(first.token);
      expect(Date.parse(first.expiresAt) - Date.now()).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);
      expect(await mongoStore.get(first.token)).toEqual(first);
      expect(await mongoStore.get('missing-token')).toBeNull();
    });
  });
  ```

- [ ] **Step 2: Confirm the tests fail before implementation**

  Run: `npm run test:unit -- tests/unit/pi-platform.test.ts`
  Expected: FAIL — `Failed to resolve import "../../lib/pi/platform"`

- [ ] **Step 3: Define the Pi platform and session contracts**

  `lib/pi/platform.ts`:

  ```ts
  export interface PiIdentity {
    uid: string;
    username: string;
  }

  export interface NotifyInput {
    userUid: string;
    title: string;
    body: string;
    subroute: string;
  }

  export interface NotifyResult {
    delivered: boolean;
    error?: string;
  }

  export interface PiPlatform {
    verifyAccessToken(accessToken: string): Promise<PiIdentity>;
    notify(input: NotifyInput): Promise<NotifyResult>;
  }
  ```

  `lib/session/types.ts`:

  ```ts
  import type { PiIdentity } from '../pi/platform';

  export interface SessionRecord {
    token: string;
    uid: string;
    username: string;
    expiresAt: string;
  }

  export interface SessionStore {
    create(identity: PiIdentity): Promise<SessionRecord>;
    get(token: string): Promise<SessionRecord | null>;
  }
  ```

- [ ] **Step 4: Implement the real Pi adapter (env var names only, no committed secrets)**

  `lib/pi/real.ts`:

  ```ts
  import type { AppConfig } from '../config';
  import type { NotifyInput, NotifyResult, PiIdentity, PiPlatform } from './platform';

  export function createRealPiPlatform(config: AppConfig): PiPlatform {
    const baseUrl = config.piBaseUrl.replace(/\/$/, '');

    return {
      async verifyAccessToken(accessToken: string): Promise<PiIdentity> {
        const response = await fetch(`${baseUrl}/v2/me`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!response.ok) {
          throw new Error(`Pi /v2/me failed with status ${response.status}`);
        }
        const payload: unknown = await response.json();
        if (typeof payload !== 'object' || payload === null) {
          throw new Error('Pi /v2/me returned no object');
        }
        const fields = payload as { uid?: unknown; username?: unknown };
        if (
          typeof fields.uid !== 'string' ||
          typeof fields.username !== 'string' ||
          fields.uid.length === 0 ||
          fields.username.length === 0
        ) {
          throw new Error('Pi /v2/me returned missing uid or username');
        }
        return { uid: fields.uid, username: fields.username };
      },

      async notify(input: NotifyInput): Promise<NotifyResult> {
        if (!input.subroute.startsWith('/')) {
          return { delivered: false, error: 'subroute must start with /' };
        }
        const apiKey = config.piApiKey;
        if (apiKey === undefined || apiKey === '') {
          return { delivered: false, error: 'PI_API_KEY is not configured' };
        }
        try {
          const response = await fetch(`${baseUrl}/v2/in_app_notifications/notify`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Key ${apiKey}`,
            },
            body: JSON.stringify({
              notifications: [
                {
                  title: input.title,
                  body: input.body,
                  user_uid: input.userUid,
                  subroute: input.subroute,
                },
              ],
            }),
          });
          if (!response.ok) {
            return { delivered: false, error: `Pi notify failed with status ${response.status}` };
          }
          return { delivered: true };
        } catch (error: unknown) {
          return {
            delivered: false,
            error: error instanceof Error ? error.message : 'Pi notify failed',
          };
        }
      },
    };
  }
  ```

- [ ] **Step 5: Implement the fixture-backed mock adapter**

  `lib/pi/mock.ts`:

  ```ts
  import fixtureData from '../../tests/fixtures/bottles.json';
  import type { BottleRecord } from '../bottle/types';
  import type { NotifyInput, NotifyResult, PiIdentity, PiPlatform } from './platform';

  const TOKEN_PREFIX = 'mock-token-';

  export function mockTokenFor(uid: string): string {
    return `${TOKEN_PREFIX}${uid}`;
  }

  export function createMockPiPlatform(): PiPlatform {
    const identities: PiIdentity[] = [];
    for (const bottle of fixtureData as unknown as BottleRecord[]) {
      identities.push({ uid: bottle.senderUid, username: bottle.senderUsername });
      if (bottle.reply !== null) {
        identities.push({ uid: bottle.reply.authorUid, username: bottle.reply.authorUsername });
      }
    }
    const unique: PiIdentity[] = [...new Map(identities.map((identity): [string, PiIdentity] => [identity.uid, identity])).values()];

    return {
      async verifyAccessToken(accessToken: string): Promise<PiIdentity> {
        const uid = accessToken.startsWith(TOKEN_PREFIX) ? accessToken.slice(TOKEN_PREFIX.length) : accessToken;
        const exact = unique.find((identity) => identity.uid === uid);
        if (exact !== undefined) return { ...exact };
        const checksum = [...accessToken].reduce((sum, character) => sum + character.charCodeAt(0), 0);
        return { ...unique[checksum % unique.length] };
      },

      async notify(input: NotifyInput): Promise<NotifyResult> {
        if (!input.subroute.startsWith('/')) {
          return { delivered: false, error: 'subroute must start with /' };
        }
        if (!unique.some((identity) => identity.uid === input.userUid)) {
          return { delivered: false, error: 'unknown userUid in mock fixtures' };
        }
        return { delivered: true };
      },
    };
  }
  ```

- [ ] **Step 6: Implement both session stores on the `sessions` collection**

  `lib/session/mongo-store.ts`:

  ```ts
  import { randomBytes } from 'node:crypto';
  import { MongoClient, type Collection } from 'mongodb';
  import type { PiIdentity } from '../pi/platform';
  import type { SessionRecord, SessionStore } from './types';

  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  export interface MongoSessionStore extends SessionStore {
    client: MongoClient;
  }

  export async function createMongoSessionStore(uri: string): Promise<SessionStore> {
    const client = new MongoClient(uri);
    await client.connect();
    const collection: Collection<SessionRecord> = client.db('pi-shoreline').collection<SessionRecord>('sessions');

    const store: MongoSessionStore = {
      client,

      async create(identity: PiIdentity): Promise<SessionRecord> {
        const record: SessionRecord = {
          token: randomBytes(32).toString('hex'),
          uid: identity.uid,
          username: identity.username,
          expiresAt: new Date(Date.now() + SEVEN_DAYS_MS).toISOString(),
        };
        await collection.insertOne(record);
        return { ...record };
      },

      async get(token: string): Promise<SessionRecord | null> {
        const record = await collection.findOne({ token });
        if (record === null || Date.parse(record.expiresAt) <= Date.now()) return null;
        return {
          token: record.token,
          uid: record.uid,
          username: record.username,
          expiresAt: record.expiresAt,
        };
      },
    };
    return store;
  }

  export async function closeMongoSessionStore(store: SessionStore): Promise<void> {
    if ('client' in store) {
      await (store as MongoSessionStore).client.close();
    }
  }
  ```

  `lib/session/mock-store.ts`:

  ```ts
  import { randomBytes } from 'node:crypto';
  import type { PiIdentity } from '../pi/platform';
  import type { SessionRecord, SessionStore } from './types';

  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  export function createMockSessionStore(): SessionStore {
    const sessions = new Map<string, SessionRecord>();
    return {
      async create(identity: PiIdentity): Promise<SessionRecord> {
        const record: SessionRecord = {
          token: randomBytes(32).toString('hex'),
          uid: identity.uid,
          username: identity.username,
          expiresAt: new Date(Date.now() + SEVEN_DAYS_MS).toISOString(),
        };
        sessions.set(record.token, record);
        return { ...record };
      },

      async get(token: string): Promise<SessionRecord | null> {
        const record = sessions.get(token);
        if (record === undefined || Date.parse(record.expiresAt) <= Date.now()) return null;
        return { ...record };
      },
    };
  }
  ```

- [ ] **Step 7: Gate — Pi platform and session-store unit tests**

  Run: `npx vitest run tests/unit/pi-platform.test.ts`
  Expected: PASS

- [ ] **Step 8: Commit (kernel-performed — no agent runs this)**

  Message: `feat(foundation): add Pi platform adapter and session store`

---

### Task 1.5: Conformance check scripts

**Files:**
- Create: `scripts/check-readme.mjs`
- Create: `scripts/check-human-gates.mjs`
- Create: `scripts/check-registration.mjs`
- Create: `scripts/check-deploy.mjs`
- Create: `scripts/check-submission.mjs`

**Depends on:** Task 1.1
**Effort:** low
**Model tier:** fast
**Provides:** `check:readme`, `check:human-gates`, `check:registration`, `check:deploy`, `check:submission`
**Requires:** `test:unit`

- [ ] **Step 1: Confirm the `test:unit` prerequisite from Task 1.1**

  Run: `npm run test:unit -- --passWithNoTests`
  Expected: exit code 0; Vitest reports no failing unit files

- [ ] **Step 2: Implement the fence-aware README schema validator**

  `scripts/check-readme.mjs`:

  ```js
  import { readFileSync } from 'node:fs';
  import path from 'node:path';
  import { fileURLToPath } from 'node:url';

  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const STAMP = '<!-- readme-schema: R1-web-app v1 -->';
  const HEADINGS = [
    '# Pi Shoreline',
    '## Demo',
    '## What it does',
    '## Quickstart',
    '## Built at Pi Next Hackathon 2026',
    '## How it works',
    '## Tech stack',
    '## Run locally',
    '## Roadmap',
    '## License',
  ];

  function fail(reason) {
    console.error(`FAIL: ${reason}`);
    process.exitCode = 1;
  }

  function outsideFences(source) {
    const visible = [];
    let fence = null;
    for (const line of source.split(/\r?\n/)) {
      const marker = /^\s*(`{3,}|~{3,})/.exec(line);
      if (marker !== null) {
        const character = marker[1][0];
        if (fence === null) fence = character;
        else if (character === fence) fence = null;
        continue;
      }
      if (fence === null) visible.push(line);
    }
    return visible;
  }

  let source;
  try {
    source = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  } catch (error) {
    fail('README.md is missing (schema R1-web-app v1)');
  }

  if (source !== undefined) {
    const visible = outsideFences(source);
    const stamps = visible.filter((line) => line.trim() === STAMP).length;
    if (stamps !== 1) fail(`expected exactly one stamp "${STAMP}", found ${stamps}`);
    for (const heading of HEADINGS) {
      const count = visible.filter((line) => line === heading).length;
      if (count !== 1) fail(`expected exactly one literal heading "${heading}", found ${count}`);
    }
    if (process.exitCode !== 1) console.log('PASS');
  }
  ```

- [ ] **Step 3: Prove the README validator fails on the current repo (no README yet)**

  Run: `npm run check:readme`
  Expected: FAIL — `FAIL: README.md is missing (schema R1-web-app v1)`

- [ ] **Step 4: Implement the committed-secret and env-name scan**

  `scripts/check-human-gates.mjs`:

  ```js
  import { readFileSync, readdirSync } from 'node:fs';
  import path from 'node:path';
  import { fileURLToPath } from 'node:url';

  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const SKIP_DIRS = new Set(['.git', 'node_modules', '.next', 'coverage', 'playwright-report', 'test-results']);
  const SKIP_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.ico', '.woff', '.woff2']);
  const SECRET_KEY_NAMES = ['PI_API_KEY', 'PI_NETWORK_API' + '_KEY', 'PI_WALLET' + '_SEED', 'SESSION_SECRET'];
  const ASSIGNMENT = /^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/;
  const BEARER_TOKEN = /Bearer\s+[A-Za-z0-9._-]{16,}/;

  function fail(reason) {
    console.error(`FAIL: ${reason}`);
    process.exitCode = 1;
  }

  function walk(directory) {
    const paths = [];
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) paths.push(...walk(full));
      else if (entry.isFile() && !SKIP_EXTENSIONS.has(path.extname(entry.name))) paths.push(full);
    }
    return paths;
  }

  for (const file of walk(ROOT)) {
    let source;
    try {
      source = readFileSync(file, 'utf8');
    } catch (error) {
      continue;
    }
    const relative = path.relative(ROOT, file);
    if (BEARER_TOKEN.test(source)) fail(`${relative} contains a bearer token value`);
    for (const line of source.split(/\r?\n/)) {
      const assignment = ASSIGNMENT.exec(line.trim());
      if (assignment !== null && SECRET_KEY_NAMES.includes(assignment[1]) && assignment[2].trim() !== '') {
        fail(`${relative} contains a committed secret assignment`);
      }
    }
  }

  const envExamplePath = path.join(ROOT, '.env.example');
  let envExample;
  try {
    envExample = readFileSync(envExamplePath, 'utf8');
  } catch (error) {
    fail('.env.example is missing');
  }

  if (envExample !== undefined) {
    for (const line of envExample.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed === '' || trimmed.startsWith('#')) continue;
      const assignment = ASSIGNMENT.exec(trimmed);
      if (assignment === null) {
        fail(`.env.example line is not an env var NAME: ${trimmed}`);
      } else if (SECRET_KEY_NAMES.includes(assignment[1]) && assignment[2].trim() !== '') {
        fail(`.env.example must declare ${assignment[1]} as a name with an empty value`);
      }
    }
  }

  if (process.exitCode !== 1) console.log('PASS');
  ```

- [ ] **Step 5: Implement the sandbox registration gate check**

  `scripts/check-registration.mjs`:

  ```js
  import { readFileSync } from 'node:fs';
  import path from 'node:path';
  import { fileURLToPath } from 'node:url';

  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const DOC = path.join(ROOT, 'docs/gates/pi-sandbox-accounts.md');
  const HEADINGS = ['# Pi sandbox registration', '## Accounts', '## Development URL'];
  const TOKEN_LIKE = /Bearer\s+[A-Za-z0-9._-]{16,}|[A-Za-z0-9_-]{32,}/;

  function fail(reason) {
    console.error(`FAIL: ${reason}`);
    process.exitCode = 1;
  }

  let source;
  try {
    source = readFileSync(DOC, 'utf8');
  } catch (error) {
    fail('docs/gates/pi-sandbox-accounts.md is missing');
  }

  if (source !== undefined) {
    for (const heading of HEADINGS) {
      if (!source.split(/\r?\n/).includes(heading)) fail(`docs/gates/pi-sandbox-accounts.md is missing "${heading}"`);
    }
    if (TOKEN_LIKE.test(source)) fail('docs/gates/pi-sandbox-accounts.md contains a token-like string');
  }

  if (process.exitCode !== 1) console.log('PASS');
  ```

- [ ] **Step 6: Implement the deployment record gate check**

  `scripts/check-deploy.mjs`:

  ```js
  import { readFileSync } from 'node:fs';
  import path from 'node:path';
  import { fileURLToPath } from 'node:url';

  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const DOC = path.join(ROOT, 'docs/gates/deployment.md');
  const HEADINGS = ['# Deployment record', '## Live URL', '## Environment variables'];
  const SECRET_KEY_NAMES = ['PI_API_KEY', 'PI_NETWORK_API' + '_KEY', 'PI_WALLET' + '_SEED', 'SESSION_SECRET'];
  const ASSIGNMENT = /^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/;
  const BEARER_TOKEN = /Bearer\s+[A-Za-z0-9._-]{16,}/;

  function fail(reason) {
    console.error(`FAIL: ${reason}`);
    process.exitCode = 1;
  }

  let source;
  try {
    source = readFileSync(DOC, 'utf8');
  } catch (error) {
    fail('docs/gates/deployment.md is missing');
  }

  if (source !== undefined) {
    for (const heading of HEADINGS) {
      if (!source.split(/\r?\n/).includes(heading)) fail(`docs/gates/deployment.md is missing "${heading}"`);
    }
    if (BEARER_TOKEN.test(source)) fail('docs/gates/deployment.md contains a bearer token value');
    for (const line of source.split(/\r?\n/)) {
      const assignment = ASSIGNMENT.exec(line.trim());
      if (assignment !== null && SECRET_KEY_NAMES.includes(assignment[1]) && assignment[2].trim() !== '') {
        fail('docs/gates/deployment.md contains a secret value');
      }
    }
  }

  if (process.exitCode !== 1) console.log('PASS');
  ```

- [ ] **Step 7: Implement the submission-draft placeholder check**

  `scripts/check-submission.mjs`:

  ```js
  import { readFileSync } from 'node:fs';
  import path from 'node:path';
  import { fileURLToPath } from 'node:url';

  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const DOC = path.join(ROOT, 'docs/gates/submission-draft.md');

  function fail(reason) {
    console.error(`FAIL: ${reason}`);
    process.exitCode = 1;
  }

  let source;
  try {
    source = readFileSync(DOC, 'utf8');
  } catch (error) {
    fail('docs/gates/submission-draft.md is missing');
  }

  if (source !== undefined) {
    const pending = source.split(/\r?\n/).filter((line) => line.includes('TBD-post-build:'));
    if (pending.length !== 0) fail(`docs/gates/submission-draft.md has ${pending.length} unresolved TBD-post-build lines`);
  }

  if (process.exitCode !== 1) console.log('PASS');
  ```

- [ ] **Step 8: Gate — human-gate conformance check**

  Run: `npm run check:human-gates`
  Expected: PASS

- [ ] **Step 9: Commit (kernel-performed — no agent runs this)**

  Message: `chore: add mechanical checks for human gates and README schema`
