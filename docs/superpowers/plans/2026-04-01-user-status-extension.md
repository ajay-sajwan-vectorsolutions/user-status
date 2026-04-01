# User Status VS Code Extension — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a VS Code sidebar extension that shows each developer's Git activity and Claude Code usage stats (daily/weekly/monthly) in a persistent panel.

**Architecture:** Extension host (Node.js) fetches data from GitHub GraphQL API and local `~/.claude/` files, caches results in-memory with a 2-minute TTL, and streams updates to a React WebView panel via `postMessage`. GitHub auth uses VS Code's built-in OAuth provider.

**Tech Stack:** TypeScript, VS Code Extension API, React 18, GitHub GraphQL API, better-sqlite3, Webpack 5, Jest + ts-jest

---

## File Map

| File | Responsibility |
|---|---|
| `extension/package.json` | Extension manifest, scripts, dependencies |
| `extension/tsconfig.json` | TypeScript config for extension host (Node target) |
| `extension/tsconfig.webview.json` | TypeScript config for WebView (DOM target, JSX) |
| `extension/webpack.config.js` | Two entry points: extension host + WebView React bundle |
| `extension/jest.config.ts` | Jest + ts-jest, VS Code API mock |
| `extension/resources/icon.svg` | Activity Bar icon |
| `extension/src/types.ts` | All shared types: StatsData, Period, HostMessage, WebViewMessage |
| `extension/src/cache.ts` | Generic in-memory TTL cache |
| `extension/src/scheduler.ts` | 2-minute interval timer with manual trigger |
| `extension/src/providers/claudeCode.ts` | Reads `live-today-stats.json` + queries `analytics.db` |
| `extension/src/providers/github.ts` | GitHub GraphQL: commits, line stats, PR approvals |
| `extension/src/panel.ts` | WebviewViewProvider: lifecycle, message bus, refresh orchestration |
| `extension/src/extension.ts` | Activation entry point: registers panel, scheduler, commands |
| `extension/webview-src/types.ts` | Mirror of src/types.ts (no vscode import) |
| `extension/webview-src/index.tsx` | React entry point |
| `extension/webview-src/App.tsx` | Root: tabs, header, welcome screen, card layout |
| `extension/webview-src/GitStatsCard.tsx` | Git stats table with color-coded line deltas |
| `extension/webview-src/ClaudeStatsCard.tsx` | Claude stats table with context progress bar |
| `extension/test/__mocks__/vscode.ts` | VS Code API stub for Jest |
| `extension/test/cache.test.ts` | Unit tests for Cache |
| `extension/test/scheduler.test.ts` | Unit tests for Scheduler |
| `extension/test/claudeCode.test.ts` | Unit tests for ClaudeCodeProvider (pure functions) |
| `extension/test/github.test.ts` | Unit tests for GitHubProvider (pure functions) |
| `extension/.vscodeignore` | Files excluded from .vsix (keeps node_modules for native deps) |

---

## Task 1: Scaffold the extension project

**Files:**
- Create: `extension/package.json`
- Create: `extension/tsconfig.json`
- Create: `extension/tsconfig.webview.json`
- Create: `extension/webpack.config.js`
- Create: `extension/jest.config.ts`
- Create: `extension/test/__mocks__/vscode.ts`
- Create: `extension/resources/icon.svg`

- [ ] **Step 1: Create directory structure**

```bash
mkdir -p extension/src/providers extension/webview-src extension/test/__mocks__ extension/resources extension/dist
```

- [ ] **Step 2: Write package.json**

Create `extension/package.json`:

```json
{
  "name": "user-status",
  "displayName": "User Status",
  "description": "Daily, weekly, and monthly developer stats in your sidebar.",
  "version": "0.0.1",
  "engines": { "vscode": "^1.85.0" },
  "categories": ["Other"],
  "activationEvents": [],
  "main": "./dist/extension.js",
  "contributes": {
    "viewsContainers": {
      "activitybar": [
        { "id": "user-status", "title": "User Status", "icon": "resources/icon.svg" }
      ]
    },
    "views": {
      "user-status": [
        { "type": "webview", "id": "userStatus.panel", "name": "User Status" }
      ]
    },
    "commands": [
      { "command": "userStatus.refresh", "title": "User Status: Refresh" }
    ]
  },
  "scripts": {
    "build": "webpack --mode production",
    "dev": "webpack --mode development --watch",
    "test": "jest",
    "package": "vsce package --no-dependencies"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.8",
    "@types/jest": "^29.5.12",
    "@types/node": "^20.0.0",
    "@types/react": "^18.0.0",
    "@types/react-dom": "^18.0.0",
    "@types/vscode": "^1.85.0",
    "@vscode/vsce": "^2.24.0",
    "css-loader": "^6.10.0",
    "jest": "^29.7.0",
    "style-loader": "^3.3.4",
    "ts-jest": "^29.2.0",
    "ts-loader": "^9.5.1",
    "typescript": "^5.4.0",
    "webpack": "^5.91.0",
    "webpack-cli": "^5.1.4"
  },
  "dependencies": {
    "better-sqlite3": "^9.4.3",
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  }
}
```

- [ ] **Step 3: Write tsconfig.json**

Create `extension/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "webview-src", "test"]
}
```

- [ ] **Step 4: Write tsconfig.webview.json**

Create `extension/tsconfig.webview.json`:

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2020", "DOM"],
    "strict": true,
    "esModuleInterop": true,
    "jsx": "react",
    "skipLibCheck": true
  },
  "include": ["webview-src/**/*"]
}
```

- [ ] **Step 5: Write webpack.config.js**

Create `extension/webpack.config.js`:

```javascript
const path = require('path');

const extensionConfig = {
  target: 'node',
  mode: 'none',
  entry: './src/extension.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'extension.js',
    libraryTarget: 'commonjs2'
  },
  externals: {
    vscode: 'commonjs vscode',
    'better-sqlite3': 'commonjs better-sqlite3'
  },
  resolve: { extensions: ['.ts', '.js'] },
  module: {
    rules: [{ test: /\.ts$/, loader: 'ts-loader', exclude: /node_modules/ }]
  }
};

const webviewConfig = {
  target: 'web',
  mode: 'none',
  entry: './webview-src/index.tsx',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'webview.js'
  },
  resolve: { extensions: ['.tsx', '.ts', '.js'] },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        loader: 'ts-loader',
        exclude: /node_modules/,
        options: { configFile: 'tsconfig.webview.json' }
      }
    ]
  }
};

module.exports = [extensionConfig, webviewConfig];
```

- [ ] **Step 6: Write jest.config.ts**

Create `extension/jest.config.ts`:

```typescript
import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  moduleNameMapper: {
    '^vscode$': '<rootDir>/test/__mocks__/vscode.ts'
  }
};

export default config;
```

- [ ] **Step 7: Write the VS Code API mock**

Create `extension/test/__mocks__/vscode.ts`:

```typescript
export const authentication = {
  getSession: jest.fn()
};
export const workspace = {
  getConfiguration: jest.fn().mockReturnValue({ get: jest.fn().mockReturnValue('') })
};
export const window = {
  showErrorMessage: jest.fn()
};
export const Uri = {
  joinPath: jest.fn(),
  file: jest.fn()
};
```

- [ ] **Step 8: Write the icon**

Create `extension/resources/icon.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <circle cx="12" cy="12" r="10"/>
  <path d="M12 6v6l4 2"/>
</svg>
```

- [ ] **Step 9: Install dependencies**

```bash
cd extension && npm install
```

Expected: `node_modules/` created, no errors.

- [ ] **Step 10: Commit**

```bash
cd extension
git add package.json tsconfig.json tsconfig.webview.json webpack.config.js jest.config.ts resources/icon.svg test/__mocks__/vscode.ts
git commit -m "feat: scaffold user-status VS Code extension"
```

---

## Task 2: Define shared types

**Files:**
- Create: `extension/src/types.ts`

- [ ] **Step 1: Write types.ts**

Create `extension/src/types.ts`:

```typescript
export type Period = 'daily' | 'weekly' | 'monthly';

export interface GitStats {
  commits: number;
  linesAdded: number;
  linesDeleted: number;
  netLines: number;
  reposWorked: number;
  prsApproved: number;
}

export interface ClaudeStats {
  tokensUsed: number;
  cost: number;
  sessions: number;
  contextRemainingPercent: number | null;
}

export interface StatsData {
  period: Period;
  git: GitStats;
  claude: ClaudeStats;
  userLogin: string;
  avatarUrl: string;
  updatedAt: number;
}

// Extension host → WebView
export type HostMessage =
  | { type: 'stats'; data: StatsData }
  | { type: 'loading' }
  | { type: 'error'; message: string }
  | { type: 'needsAuth' };

// WebView → Extension host
export type WebViewMessage =
  | { type: 'refresh' }
  | { type: 'changePeriod'; period: Period }
  | { type: 'connectGitHub' };
```

- [ ] **Step 2: Commit**

```bash
git add src/types.ts
git commit -m "feat: add shared TypeScript types"
```

---

## Task 3: Implement Cache with TTL

**Files:**
- Create: `extension/test/cache.test.ts`
- Create: `extension/src/cache.ts`

- [ ] **Step 1: Write failing tests**

Create `extension/test/cache.test.ts`:

```typescript
import { Cache } from '../src/cache';

describe('Cache', () => {
  it('returns undefined for missing key', () => {
    const cache = new Cache<string>();
    expect(cache.get('missing')).toBeUndefined();
  });

  it('returns value within TTL', () => {
    const cache = new Cache<string>();
    cache.set('key', 'hello', 5000);
    expect(cache.get('key')).toBe('hello');
  });

  it('returns undefined after TTL expires', () => {
    const cache = new Cache<string>();
    cache.set('key', 'hello', -1); // already expired
    expect(cache.get('key')).toBeUndefined();
  });

  it('deletes a key', () => {
    const cache = new Cache<string>();
    cache.set('key', 'hello', 5000);
    cache.delete('key');
    expect(cache.get('key')).toBeUndefined();
  });

  it('clears all keys', () => {
    const cache = new Cache<string>();
    cache.set('a', '1', 5000);
    cache.set('b', '2', 5000);
    cache.clear();
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBeUndefined();
  });

  it('overwrites on second set', () => {
    const cache = new Cache<string>();
    cache.set('key', 'first', 5000);
    cache.set('key', 'second', 5000);
    expect(cache.get('key')).toBe('second');
  });
});
```

- [ ] **Step 2: Run tests — expect failure**

```bash
cd extension && npx jest test/cache.test.ts
```

Expected: `Cannot find module '../src/cache'`

- [ ] **Step 3: Implement cache.ts**

Create `extension/src/cache.ts`:

```typescript
interface Entry<T> {
  value: T;
  expiresAt: number;
}

export class Cache<T> {
  private readonly store = new Map<string, Entry<T>>();

  set(key: string, value: T, ttlMs: number): void {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
npx jest test/cache.test.ts
```

Expected: `6 passed`

- [ ] **Step 5: Commit**

```bash
git add src/cache.ts test/cache.test.ts
git commit -m "feat: add TTL cache"
```

---

## Task 4: Implement Scheduler

**Files:**
- Create: `extension/test/scheduler.test.ts`
- Create: `extension/src/scheduler.ts`

- [ ] **Step 1: Write failing tests**

Create `extension/test/scheduler.test.ts`:

```typescript
import { Scheduler } from '../src/scheduler';

describe('Scheduler', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('fires callback at each interval', () => {
    const cb = jest.fn();
    const s = new Scheduler(2000, cb);
    s.start();
    jest.advanceTimersByTime(6000);
    expect(cb).toHaveBeenCalledTimes(3);
    s.stop();
  });

  it('stops after stop()', () => {
    const cb = jest.fn();
    const s = new Scheduler(2000, cb);
    s.start();
    jest.advanceTimersByTime(2500);
    s.stop();
    jest.advanceTimersByTime(4000);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('triggerNow() fires immediately', () => {
    const cb = jest.fn();
    const s = new Scheduler(60000, cb);
    s.triggerNow();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('restarting resets the interval', () => {
    const cb = jest.fn();
    const s = new Scheduler(2000, cb);
    s.start();
    jest.advanceTimersByTime(1000);
    s.start();
    jest.advanceTimersByTime(2000);
    expect(cb).toHaveBeenCalledTimes(1);
    s.stop();
  });
});
```

- [ ] **Step 2: Run tests — expect failure**

```bash
npx jest test/scheduler.test.ts
```

Expected: `Cannot find module '../src/scheduler'`

- [ ] **Step 3: Implement scheduler.ts**

Create `extension/src/scheduler.ts`:

```typescript
export class Scheduler {
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly intervalMs: number,
    private readonly callback: () => void | Promise<void>
  ) {}

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.callback(), this.intervalMs);
  }

  stop(): void {
    if (this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  triggerNow(): void {
    void this.callback();
  }
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
npx jest test/scheduler.test.ts
```

Expected: `4 passed`

- [ ] **Step 5: Commit**

```bash
git add src/scheduler.ts test/scheduler.test.ts
git commit -m "feat: add interval scheduler"
```

---

## Task 5: Implement ClaudeCodeProvider

**Files:**
- Create: `extension/test/claudeCode.test.ts`
- Create: `extension/src/providers/claudeCode.ts`

The provider reads two local Claude Code files:
- `~/.claude/live-today-stats.json` → daily totals (`totalTokens`, `cost`, `conversations`)
- `~/.claude/analytics.db` → SQLite `daily_snapshots` table with columns: `date TEXT, cost REAL, messages INTEGER, tokens INTEGER, sessions INTEGER`

`better-sqlite3` is an external (not bundled by webpack) — it runs natively in VS Code's Node host.

- [ ] **Step 1: Write failing tests**

Create `extension/test/claudeCode.test.ts`:

```typescript
import { ClaudeCodeProvider } from '../src/providers/claudeCode';

describe('ClaudeCodeProvider.parseLiveTodayStats', () => {
  it('parses a valid file', () => {
    const raw = JSON.stringify({
      totalTokens: 288330,
      cost: 1.15,
      conversations: 1
    });
    const result = ClaudeCodeProvider.parseLiveTodayStats(raw);
    expect(result.tokensUsed).toBe(288330);
    expect(result.cost).toBe(1.15);
    expect(result.sessions).toBe(1);
    expect(result.contextRemainingPercent).toBeNull();
  });

  it('returns zeros for empty object', () => {
    const result = ClaudeCodeProvider.parseLiveTodayStats('{}');
    expect(result.tokensUsed).toBe(0);
    expect(result.cost).toBe(0);
    expect(result.sessions).toBe(0);
  });

  it('throws on invalid JSON', () => {
    expect(() => ClaudeCodeProvider.parseLiveTodayStats('not-json')).toThrow();
  });
});

describe('ClaudeCodeProvider.aggregateSnapshots', () => {
  it('sums tokens, cost, sessions across rows', () => {
    const rows = [
      { tokens: 100000, cost: 0.50, sessions: 2 },
      { tokens: 200000, cost: 1.00, sessions: 3 }
    ];
    const result = ClaudeCodeProvider.aggregateSnapshots(rows);
    expect(result.tokensUsed).toBe(300000);
    expect(result.cost).toBeCloseTo(1.50);
    expect(result.sessions).toBe(5);
    expect(result.contextRemainingPercent).toBeNull();
  });

  it('returns zeros for empty input', () => {
    const result = ClaudeCodeProvider.aggregateSnapshots([]);
    expect(result.tokensUsed).toBe(0);
    expect(result.cost).toBe(0);
    expect(result.sessions).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests — expect failure**

```bash
npx jest test/claudeCode.test.ts
```

Expected: `Cannot find module '../src/providers/claudeCode'`

- [ ] **Step 3: Implement claudeCode.ts**

Create `extension/src/providers/claudeCode.ts`:

```typescript
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import Database from 'better-sqlite3';
import type { ClaudeStats, Period } from '../types';

interface LiveTodayFile {
  totalTokens?: number;
  cost?: number;
  conversations?: number;
}

interface SnapshotRow {
  tokens: number;
  cost: number;
  sessions: number;
}

export class ClaudeCodeProvider {
  private readonly claudeDir = path.join(os.homedir(), '.claude');

  async getStats(period: Period): Promise<ClaudeStats> {
    return period === 'daily' ? this.readDailyFile() : this.queryDb(period);
  }

  private readDailyFile(): ClaudeStats {
    const filePath = path.join(this.claudeDir, 'live-today-stats.json');
    const raw = fs.readFileSync(filePath, 'utf-8');
    return ClaudeCodeProvider.parseLiveTodayStats(raw);
  }

  private queryDb(period: Period): ClaudeStats {
    const dbPath = path.join(this.claudeDir, 'analytics.db');
    const db = new Database(dbPath, { readonly: true });

    const days = period === 'weekly' ? 7 : 30;
    const since = new Date();
    since.setDate(since.getDate() - days);
    const sinceStr = since.toISOString().slice(0, 10);

    const rows = db
      .prepare('SELECT tokens, cost, sessions FROM daily_snapshots WHERE date >= ?')
      .all(sinceStr) as SnapshotRow[];

    db.close();
    return ClaudeCodeProvider.aggregateSnapshots(rows);
  }

  static parseLiveTodayStats(raw: string): ClaudeStats {
    const data = JSON.parse(raw) as LiveTodayFile;
    return {
      tokensUsed: data.totalTokens ?? 0,
      cost: data.cost ?? 0,
      sessions: data.conversations ?? 0,
      contextRemainingPercent: null
    };
  }

  static aggregateSnapshots(rows: SnapshotRow[]): ClaudeStats {
    const totals = rows.reduce(
      (acc, row) => ({
        tokensUsed: acc.tokensUsed + (row.tokens ?? 0),
        cost: acc.cost + (row.cost ?? 0),
        sessions: acc.sessions + (row.sessions ?? 0)
      }),
      { tokensUsed: 0, cost: 0, sessions: 0 }
    );
    return { ...totals, contextRemainingPercent: null };
  }
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
npx jest test/claudeCode.test.ts
```

Expected: `5 passed`

- [ ] **Step 5: Commit**

```bash
git add src/providers/claudeCode.ts test/claudeCode.test.ts
git commit -m "feat: add ClaudeCodeProvider (reads live-today-stats.json and analytics.db)"
```

---

## Task 6: Implement GitHubProvider

**Files:**
- Create: `extension/test/github.test.ts`
- Create: `extension/src/providers/github.ts`

Three GitHub GraphQL operations:
1. **Viewer** — get authenticated user's `login`, `avatarUrl`, `id` (Node ID)
2. **Contributions** — `contributionsCollection` for commit count + repo list per period
3. **Repo line stats** — `history` on each repo's default branch filtered by author ID
4. **PR approvals** — `search` API with `review:approved reviewed-by:{login}`

`authenticate()` caches viewer identity after first call. Uses `silent: true` for background refreshes (no OAuth pop-up if token expired mid-session).

- [ ] **Step 1: Write failing tests**

Create `extension/test/github.test.ts`:

```typescript
import { GitHubProvider } from '../src/providers/github';

describe('GitHubProvider.buildDateRange', () => {
  it('daily: from is start of today, to is end of today', () => {
    const { from, to } = GitHubProvider.buildDateRange('daily');
    const today = new Date().toISOString().slice(0, 10);
    expect(from).toContain(today);
    expect(to).toContain(today);
  });

  it('weekly: from is 7 days ago', () => {
    const { from } = GitHubProvider.buildDateRange('weekly');
    const d = new Date();
    d.setDate(d.getDate() - 7);
    expect(from).toContain(d.toISOString().slice(0, 10));
  });

  it('monthly: from is 30 days ago', () => {
    const { from } = GitHubProvider.buildDateRange('monthly');
    const d = new Date();
    d.setDate(d.getDate() - 30);
    expect(from).toContain(d.toISOString().slice(0, 10));
  });
});

describe('GitHubProvider.calcLineStats', () => {
  it('sums additions and deletions across repos', () => {
    const repos = [
      { nodes: [{ additions: 100, deletions: 20 }, { additions: 50, deletions: 10 }] },
      { nodes: [{ additions: 200, deletions: 80 }] }
    ];
    const result = GitHubProvider.calcLineStats(repos);
    expect(result.linesAdded).toBe(350);
    expect(result.linesDeleted).toBe(110);
    expect(result.netLines).toBe(240);
  });

  it('returns zeros for empty repos', () => {
    const result = GitHubProvider.calcLineStats([]);
    expect(result.linesAdded).toBe(0);
    expect(result.linesDeleted).toBe(0);
    expect(result.netLines).toBe(0);
  });

  it('handles repos with empty node lists', () => {
    const result = GitHubProvider.calcLineStats([{ nodes: [] }]);
    expect(result.linesAdded).toBe(0);
    expect(result.linesDeleted).toBe(0);
  });
});
```

- [ ] **Step 2: Run tests — expect failure**

```bash
npx jest test/github.test.ts
```

Expected: `Cannot find module '../src/providers/github'`

- [ ] **Step 3: Implement github.ts**

Create `extension/src/providers/github.ts`:

```typescript
import * as vscode from 'vscode';
import type { GitStats, Period } from '../types';

const GH_GRAPHQL = 'https://api.github.com/graphql';

interface CommitNode { additions: number; deletions: number; }
interface RepoHistory { nodes: CommitNode[]; }

const VIEWER_QUERY = `query { viewer { login avatarUrl id } }`;

const CONTRIBUTIONS_QUERY = `
  query Contributions($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        commitContributionsByRepository(maxRepositories: 25) {
          repository { owner { login } name }
        }
      }
    }
  }
`;

const REPO_STATS_QUERY = `
  query RepoStats($owner: String!, $name: String!, $since: GitTimestamp!, $until: GitTimestamp!, $authorId: ID!) {
    repository(owner: $owner, name: $name) {
      defaultBranchRef {
        target {
          ... on Commit {
            history(since: $since, until: $until, author: { id: $authorId }) {
              nodes { additions deletions }
            }
          }
        }
      }
    }
  }
`;

const PR_APPROVALS_QUERY = `
  query PRApprovals($q: String!) {
    search(query: $q, type: ISSUE, first: 1) { issueCount }
  }
`;

export class GitHubProvider {
  private token: string | undefined;
  private viewerLogin: string | undefined;
  private viewerAvatarUrl: string | undefined;
  private viewerNodeId: string | undefined;

  /** Authenticates via VS Code's built-in GitHub OAuth.
   *  Idempotent: returns cached identity if already authenticated.
   *  Pass silent=true for background calls (no pop-up if session is gone). */
  async authenticate(silent = false): Promise<{ login: string; avatarUrl: string } | null> {
    if (this.token && this.viewerLogin && this.viewerAvatarUrl) {
      return { login: this.viewerLogin, avatarUrl: this.viewerAvatarUrl };
    }

    const session = await vscode.authentication.getSession(
      'github',
      ['read:user', 'repo'],
      { createIfNone: !silent, silent }
    );

    if (!session) return null;

    this.token = session.accessToken;

    const data = await this.gql<{ viewer: { login: string; avatarUrl: string; id: string } }>(
      VIEWER_QUERY, {}
    );
    this.viewerLogin = data.viewer.login;
    this.viewerAvatarUrl = data.viewer.avatarUrl;
    this.viewerNodeId = data.viewer.id;

    return { login: data.viewer.login, avatarUrl: data.viewer.avatarUrl };
  }

  async getStats(period: Period): Promise<GitStats> {
    if (!this.token || !this.viewerLogin || !this.viewerNodeId) {
      throw new Error('Not authenticated — call authenticate() first.');
    }

    const { from, to } = GitHubProvider.buildDateRange(period);

    // 1. Get commit count and list of repos contributed to
    const contribData = await this.gql<{
      user: {
        contributionsCollection: {
          totalCommitContributions: number;
          commitContributionsByRepository: Array<{
            repository: { owner: { login: string }; name: string };
          }>;
        };
      };
    }>(CONTRIBUTIONS_QUERY, { login: this.viewerLogin, from, to });

    const collection = contribData.user.contributionsCollection;
    const commits = collection.totalCommitContributions;
    const reposWorked = collection.commitContributionsByRepository.length;

    // 2. Fetch line stats per repo (sequential to respect rate limits)
    const repoHistories: RepoHistory[] = [];
    for (const { repository } of collection.commitContributionsByRepository) {
      const repoData = await this.gql<{
        repository: {
          defaultBranchRef: { target: { history: RepoHistory } } | null;
        };
      }>(REPO_STATS_QUERY, {
        owner: repository.owner.login,
        name: repository.name,
        since: from,
        until: to,
        authorId: this.viewerNodeId
      });
      const history = repoData.repository.defaultBranchRef?.target?.history;
      if (history) repoHistories.push(history);
    }

    const { linesAdded, linesDeleted, netLines } = GitHubProvider.calcLineStats(repoHistories);

    // 3. PR approvals via search API
    const fromDate = from.slice(0, 10);
    const toDate = to.slice(0, 10);
    const prQuery = `is:pr reviewed-by:${this.viewerLogin} review:approved merged:${fromDate}..${toDate}`;
    const prData = await this.gql<{ search: { issueCount: number } }>(
      PR_APPROVALS_QUERY, { q: prQuery }
    );

    return {
      commits,
      linesAdded,
      linesDeleted,
      netLines,
      reposWorked,
      prsApproved: prData.search.issueCount
    };
  }

  private async gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const response = await fetch(GH_GRAPHQL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ query, variables })
    });
    const json = await response.json() as { data: T; errors?: unknown[] };
    if (json.errors?.length) {
      throw new Error(`GitHub API: ${JSON.stringify(json.errors)}`);
    }
    return json.data;
  }

  static buildDateRange(period: Period): { from: string; to: string } {
    const to = new Date();
    to.setHours(23, 59, 59, 999);

    const from = new Date();
    if (period === 'daily') {
      from.setHours(0, 0, 0, 0);
    } else {
      from.setDate(from.getDate() - (period === 'weekly' ? 7 : 30));
      from.setHours(0, 0, 0, 0);
    }

    return { from: from.toISOString(), to: to.toISOString() };
  }

  static calcLineStats(repos: RepoHistory[]): Pick<GitStats, 'linesAdded' | 'linesDeleted' | 'netLines'> {
    let linesAdded = 0;
    let linesDeleted = 0;
    for (const repo of repos) {
      for (const node of repo.nodes) {
        linesAdded += node.additions;
        linesDeleted += node.deletions;
      }
    }
    return { linesAdded, linesDeleted, netLines: linesAdded - linesDeleted };
  }
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
npx jest test/github.test.ts
```

Expected: `6 passed`

- [ ] **Step 5: Run all tests**

```bash
npx jest
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/providers/github.ts test/github.test.ts
git commit -m "feat: add GitHubProvider with GraphQL queries for commits, line stats, and PR approvals"
```

---

## Task 7: Implement StatusPanel

**Files:**
- Create: `extension/src/panel.ts`

The panel calls `authenticate()` on every refresh (idempotent — cheap after first call). It shows `needsAuth` if the first silent auth fails, and orchestrates parallel data fetches.

- [ ] **Step 1: Create panel.ts**

Create `extension/src/panel.ts`:

```typescript
import * as vscode from 'vscode';
import type { HostMessage, WebViewMessage, Period, StatsData } from './types';
import type { GitHubProvider } from './providers/github';
import type { ClaudeCodeProvider } from './providers/claudeCode';
import type { Cache } from './cache';

const CACHE_TTL_MS = 2 * 60 * 1000;

export class StatusPanel implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private currentPeriod: Period = 'daily';

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly github: GitHubProvider,
    private readonly claude: ClaudeCodeProvider,
    private readonly cache: Cache<StatsData>
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')]
    };

    webviewView.webview.html = this.buildHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage((msg: WebViewMessage) => {
      switch (msg.type) {
        case 'refresh':
          this.cache.clear();
          void this.refresh(false);
          break;
        case 'changePeriod':
          this.currentPeriod = msg.period;
          this.cache.delete(msg.period);
          void this.refresh(false);
          break;
        case 'connectGitHub':
          void this.connectAndRefresh();
          break;
      }
    });

    // Initial load: silent auth (no pop-up)
    void this.refresh(true);
  }

  async refresh(silent: boolean): Promise<void> {
    if (!this.view) return;

    const cached = this.cache.get(this.currentPeriod);
    if (cached) {
      this.post({ type: 'stats', data: cached });
      return;
    }

    this.post({ type: 'loading' });

    try {
      const identity = await this.github.authenticate(silent);
      if (!identity) {
        this.post({ type: 'needsAuth' });
        return;
      }

      const [git, claude] = await Promise.all([
        this.github.getStats(this.currentPeriod),
        this.claude.getStats(this.currentPeriod)
      ]);

      const data: StatsData = {
        period: this.currentPeriod,
        git,
        claude,
        userLogin: identity.login,
        avatarUrl: identity.avatarUrl,
        updatedAt: Date.now()
      };

      this.cache.set(this.currentPeriod, data, CACHE_TTL_MS);
      this.post({ type: 'stats', data });
    } catch (err) {
      this.post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }

  private async connectAndRefresh(): Promise<void> {
    try {
      await this.github.authenticate(false);
      await this.refresh(false);
    } catch {
      this.post({ type: 'error', message: 'GitHub authentication failed.' });
    }
  }

  private post(msg: HostMessage): void {
    void this.view?.webview.postMessage(msg);
  }

  private buildHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js')
    );
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; script-src ${webview.cspSource}; style-src 'unsafe-inline';">
  <title>User Status</title>
</head>
<body>
  <div id="root"></div>
  <script src="${scriptUri}"></script>
</body>
</html>`;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/panel.ts
git commit -m "feat: add StatusPanel WebviewViewProvider"
```

---

## Task 8: Wire the extension entry point

**Files:**
- Create: `extension/src/extension.ts`

- [ ] **Step 1: Create extension.ts**

Create `extension/src/extension.ts`:

```typescript
import * as vscode from 'vscode';
import { StatusPanel } from './panel';
import { GitHubProvider } from './providers/github';
import { ClaudeCodeProvider } from './providers/claudeCode';
import { Cache } from './cache';
import { Scheduler } from './scheduler';
import type { StatsData } from './types';

const REFRESH_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

export function activate(context: vscode.ExtensionContext): void {
  const github = new GitHubProvider();
  const claude = new ClaudeCodeProvider();
  const cache = new Cache<StatsData>();
  const panel = new StatusPanel(context.extensionUri, github, claude, cache);
  const scheduler = new Scheduler(REFRESH_INTERVAL_MS, () => panel.refresh(true));

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('userStatus.panel', panel, {
      webviewOptions: { retainContextWhenHidden: true }
    }),
    vscode.commands.registerCommand('userStatus.refresh', () => {
      cache.clear();
      scheduler.triggerNow();
    }),
    { dispose: () => scheduler.stop() }
  );

  scheduler.start();
}

export function deactivate(): void {
  // Cleanup handled via context.subscriptions
}
```

- [ ] **Step 2: Run all unit tests**

```bash
npx jest
```

Expected: all tests pass (TypeScript compiles cleanly).

- [ ] **Step 3: Commit**

```bash
git add src/extension.ts
git commit -m "feat: wire extension activation with auto-refresh scheduler"
```

---

## Task 9: Build the WebView React app

**Files:**
- Create: `extension/webview-src/types.ts`
- Create: `extension/webview-src/index.tsx`
- Create: `extension/webview-src/App.tsx`
- Create: `extension/webview-src/GitStatsCard.tsx`
- Create: `extension/webview-src/ClaudeStatsCard.tsx`

- [ ] **Step 1: Write webview-src/types.ts**

Create `extension/webview-src/types.ts`:

```typescript
// Mirror of src/types.ts — kept separate so the webview bundle never imports 'vscode'

export type Period = 'daily' | 'weekly' | 'monthly';

export interface GitStats {
  commits: number;
  linesAdded: number;
  linesDeleted: number;
  netLines: number;
  reposWorked: number;
  prsApproved: number;
}

export interface ClaudeStats {
  tokensUsed: number;
  cost: number;
  sessions: number;
  contextRemainingPercent: number | null;
}

export interface StatsData {
  period: Period;
  git: GitStats;
  claude: ClaudeStats;
  userLogin: string;
  avatarUrl: string;
  updatedAt: number;
}

export type HostMessage =
  | { type: 'stats'; data: StatsData }
  | { type: 'loading' }
  | { type: 'error'; message: string }
  | { type: 'needsAuth' };

export type WebViewMessage =
  | { type: 'refresh' }
  | { type: 'changePeriod'; period: Period }
  | { type: 'connectGitHub' };
```

- [ ] **Step 2: Write index.tsx**

Create `extension/webview-src/index.tsx`:

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
```

- [ ] **Step 3: Write App.tsx**

Create `extension/webview-src/App.tsx`:

```tsx
import React, { useState, useEffect } from 'react';
import type { HostMessage, StatsData, Period, WebViewMessage } from './types';
import { GitStatsCard } from './GitStatsCard';
import { ClaudeStatsCard } from './ClaudeStatsCard';

declare function acquireVsCodeApi(): { postMessage: (msg: WebViewMessage) => void };
const vscode = acquireVsCodeApi();

type AppState =
  | { status: 'loading' }
  | { status: 'needsAuth' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: StatsData };

const css: Record<string, React.CSSProperties> = {
  wrap: { padding: '8px', fontFamily: 'var(--vscode-font-family)', fontSize: '13px', color: 'var(--vscode-foreground)' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' },
  tabs: { display: 'flex', gap: '4px', marginBottom: '10px' },
  tab: {
    padding: '3px 10px', cursor: 'pointer', border: 'none', borderRadius: '3px',
    background: 'var(--vscode-button-secondaryBackground)',
    color: 'var(--vscode-button-secondaryForeground)'
  },
  activeTab: { background: 'var(--vscode-button-background)', color: 'var(--vscode-button-foreground)' },
  refreshBtn: { cursor: 'pointer', background: 'none', border: 'none', color: 'var(--vscode-foreground)', fontSize: '16px' },
  ts: { fontSize: '11px', color: 'var(--vscode-descriptionForeground)', marginBottom: '8px' },
  err: { color: 'var(--vscode-errorForeground)' },
  connectBtn: {
    padding: '6px 14px', cursor: 'pointer', border: 'none', borderRadius: '3px',
    background: 'var(--vscode-button-background)', color: 'var(--vscode-button-foreground)'
  }
};

export function App(): React.ReactElement {
  const [state, setState] = useState<AppState>({ status: 'loading' });
  const [period, setPeriod] = useState<Period>('daily');

  useEffect(() => {
    const handler = (event: MessageEvent<HostMessage>) => {
      const msg = event.data;
      if (msg.type === 'stats') setState({ status: 'ready', data: msg.data });
      else if (msg.type === 'loading') setState({ status: 'loading' });
      else if (msg.type === 'error') setState({ status: 'error', message: msg.message });
      else if (msg.type === 'needsAuth') setState({ status: 'needsAuth' });
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const changePeriod = (p: Period) => {
    setPeriod(p);
    vscode.postMessage({ type: 'changePeriod', period: p });
  };

  if (state.status === 'needsAuth') {
    return (
      <div style={css.wrap}>
        <p>Connect your GitHub account to see your stats.</p>
        <button style={css.connectBtn} onClick={() => vscode.postMessage({ type: 'connectGitHub' })}>
          Connect GitHub
        </button>
      </div>
    );
  }

  if (state.status === 'error') {
    return <div style={css.wrap}><p style={css.err}>Error: {state.message}</p></div>;
  }

  if (state.status === 'loading') {
    return <div style={css.wrap}><p>Loading…</p></div>;
  }

  const { data } = state;

  return (
    <div style={css.wrap}>
      <div style={css.header}>
        <strong>User Status</strong>
        <button style={css.refreshBtn} title="Refresh" onClick={() => vscode.postMessage({ type: 'refresh' })}>↻</button>
      </div>
      <div style={css.tabs}>
        {(['daily', 'weekly', 'monthly'] as Period[]).map(p => (
          <button key={p}
            style={{ ...css.tab, ...(period === p ? css.activeTab : {}) }}
            onClick={() => changePeriod(p)}>
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </button>
        ))}
      </div>
      <div style={css.ts}>Updated {new Date(data.updatedAt).toLocaleTimeString()}</div>
      <GitStatsCard stats={data.git} />
      <ClaudeStatsCard stats={data.claude} />
    </div>
  );
}
```

- [ ] **Step 4: Write GitStatsCard.tsx**

Create `extension/webview-src/GitStatsCard.tsx`:

```tsx
import React from 'react';
import type { GitStats } from './types';

function fmt(n: number, sign = false): string {
  const s = n.toLocaleString();
  return sign && n > 0 ? `+${s}` : s;
}

const card: React.CSSProperties = {
  marginBottom: '10px', padding: '8px',
  background: 'var(--vscode-editorWidget-background)', borderRadius: '4px'
};
const title: React.CSSProperties = { fontWeight: 'bold', marginBottom: '6px' };
const tbl: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' };
const lbl: React.CSSProperties = { color: 'var(--vscode-descriptionForeground)', paddingBottom: '3px' };
const val: React.CSSProperties = { textAlign: 'right', paddingBottom: '3px' };
const add = 'var(--vscode-gitDecoration-addedResourceForeground)';
const del = 'var(--vscode-gitDecoration-deletedResourceForeground)';

export function GitStatsCard({ stats }: { stats: GitStats }): React.ReactElement {
  const rows: [string, string, string?][] = [
    ['Commits',       fmt(stats.commits)],
    ['Lines Added',   fmt(stats.linesAdded, true),   add],
    ['Lines Deleted', fmt(stats.linesDeleted, true),  del],
    ['Net',           fmt(stats.netLines, true),      stats.netLines >= 0 ? add : del],
    ['Repos Worked',  fmt(stats.reposWorked)],
    ['PRs Approved',  fmt(stats.prsApproved)]
  ];

  return (
    <div style={card}>
      <div style={title}>Git Activity</div>
      <table style={tbl}>
        <tbody>
          {rows.map(([label, value, color]) => (
            <tr key={label}>
              <td style={lbl}>{label}</td>
              <td style={{ ...val, color: color ?? 'var(--vscode-foreground)' }}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 5: Write ClaudeStatsCard.tsx**

Create `extension/webview-src/ClaudeStatsCard.tsx`:

```tsx
import React from 'react';
import type { ClaudeStats } from './types';

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

const card: React.CSSProperties = {
  marginBottom: '10px', padding: '8px',
  background: 'var(--vscode-editorWidget-background)', borderRadius: '4px'
};
const title: React.CSSProperties = { fontWeight: 'bold', marginBottom: '6px' };
const tbl: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' };
const lbl: React.CSSProperties = { color: 'var(--vscode-descriptionForeground)', paddingBottom: '3px' };
const val: React.CSSProperties = { textAlign: 'right', paddingBottom: '3px' };

function ContextBar({ pct }: { pct: number }): React.ReactElement {
  const color =
    pct >= 30 ? 'var(--vscode-charts-green)' :
    pct >= 10 ? 'var(--vscode-charts-yellow)' :
    'var(--vscode-charts-red)';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <span>{pct}%</span>
      <div style={{ flex: 1, height: '6px', background: 'var(--vscode-editorWidget-border)', borderRadius: '3px', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: '3px' }} />
      </div>
    </div>
  );
}

export function ClaudeStatsCard({ stats }: { stats: ClaudeStats }): React.ReactElement {
  return (
    <div style={card}>
      <div style={title}>Claude Code</div>
      <table style={tbl}>
        <tbody>
          <tr><td style={lbl}>Tokens Used</td><td style={val}>{fmtTokens(stats.tokensUsed)}</td></tr>
          <tr><td style={lbl}>Cost</td><td style={val}>${stats.cost.toFixed(2)}</td></tr>
          <tr><td style={lbl}>Sessions</td><td style={val}>{stats.sessions}</td></tr>
          <tr>
            <td style={lbl}>Context Left</td>
            <td style={val}>
              {stats.contextRemainingPercent !== null
                ? <ContextBar pct={stats.contextRemainingPercent} />
                : <span style={{ color: 'var(--vscode-descriptionForeground)' }}>—</span>}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 6: Build and check for errors**

```bash
cd extension && npm run dev 2>&1 | tail -30
```

Expected: `compiled successfully` (warnings acceptable, errors must be zero).

- [ ] **Step 7: Commit**

```bash
git add webview-src/
git commit -m "feat: add React WebView with Git and Claude stats cards"
```

---

## Task 10: Package as .vsix

**Files:**
- Create: `extension/.vscodeignore`

- [ ] **Step 1: Write .vscodeignore**

Create `extension/.vscodeignore`:

```
src/**
webview-src/**
test/**
webpack.config.js
tsconfig*.json
jest.config.ts
.gitignore
*.vsix
```

Note: `node_modules/` is intentionally NOT excluded — `better-sqlite3` ships a native `.node` binary that must be included in the package.

- [ ] **Step 2: Build production bundle**

```bash
cd extension && npm run build
```

Expected: `dist/extension.js` and `dist/webview.js` created with no errors.

- [ ] **Step 3: Package**

```bash
cd extension && npm run package
```

Expected: `user-status-0.0.1.vsix` created. Output will show files included in the package.

- [ ] **Step 4: Install locally and smoke test**

```bash
code --install-extension user-status-0.0.1.vsix
```

Then in VS Code:
1. Look for the clock icon in the Activity Bar → click it
2. Verify the "Connect GitHub" welcome screen appears
3. Click "Connect GitHub" → browser opens GitHub OAuth page
4. Authorize → VS Code receives the token
5. Panel populates with your stats for today

- [ ] **Step 5: Commit**

```bash
git add .vscodeignore
git commit -m "feat: add .vscodeignore and produce user-status-0.0.1.vsix"
```
