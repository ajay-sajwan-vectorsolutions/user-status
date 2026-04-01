# User Status VS Code Extension — Design Spec

**Date:** 2026-04-01
**Status:** Approved

---

## Overview

A VS Code sidebar extension that gives developers a persistent, always-visible dashboard of their productivity stats. Shows Git activity (commits, lines changed, repos, PRs approved) and Claude Code usage (tokens, cost, sessions, context remaining) across Daily, Weekly, and Monthly views.

**Initial target:** <5 users.
**Designed to scale:** Org-wide multi-user support is a future phase; architecture accommodates it without rework.

---

## Architecture

Two layers:

### Extension Host (Node.js)

Runs in VS Code's backend process. Responsible for all data fetching, caching, and scheduling.

| Component | Responsibility |
|---|---|
| `GitHubProvider` | Fetches commits, line stats, and PR approvals via GitHub GraphQL API |
| `ClaudeCodeProvider` | Reads local `~/.claude/` files for token/session/context data |
| `Scheduler` | Triggers auto-refresh every 2 minutes; exposes manual trigger |
| `Cache` | In-memory store with per-provider TTL; prevents redundant API calls |

Data flows one direction: data sources → Extension Host → WebView via `postMessage`.

### WebView Panel (React)

Rendered inside VS Code's sidebar. Receives data from the Extension Host and renders it. Stateless — no data fetching of its own.

---

## Data Providers

### GitHub Provider

**Auth:** VS Code's built-in `vscode.authentication.getSession('github', [...])` — standard GitHub OAuth flow. Opens browser for authorization, redirects back to VS Code automatically. Token stored in VS Code's secret storage (OS keychain). Users never manage tokens manually.

**Required config:** One VS Code setting — GitHub org or username (e.g., `mycompany`) to scope all queries.

**Data fetched via GitHub GraphQL API:**

| Stat | Method |
|---|---|
| Commits | GraphQL query across user's repos, filtered by author + date range |
| Lines Added / Deleted / Net | Per-commit `additions` and `deletions` from commit stats |
| Repos Worked | Distinct repos derived from the commit query |
| PRs Approved | GraphQL query for PRs where reviewer = current user and `reviewDecision = APPROVED` |

### Claude Code Provider

Reads local files from `~/.claude/` — no API key or network call required. Parses:

| Stat | Source |
|---|---|
| Tokens Used | Usage log files |
| Cost | Derived from token counts using model pricing |
| Sessions | Count of session entries in logs |
| Context Remaining | Active session state file (if present) |

Exact file structure to be confirmed during implementation by inspecting `~/.claude/`.

---

## UI / Panel Design

Single panel registered in the VS Code Activity Bar with a custom icon.

### Layout

```
┌─────────────────────────────────────┐
│  User Status  [avatar]       [↻]    │
│  [Daily]  [Weekly]  [Monthly]       │
│  Last updated: 2 mins ago           │
├─────────────────────────────────────┤
│  Git Activity                       │
│  Commits              12            │
│  Lines Added         +847           │
│  Lines Deleted       -203           │
│  Net                 +644           │
│  Repos Worked           3           │
│  PRs Approved           2           │
├─────────────────────────────────────┤
│  Claude Code                        │
│  Tokens Used          1.2M          │
│  Cost                $0.84          │
│  Sessions               5           │
│  Context Left  68%  [████████░░]    │
└─────────────────────────────────────┘
```

- Context remaining renders as a progress bar: green ≥ 30%, yellow < 30%, red < 10%.
- Panel respects VS Code's active theme (light/dark) via CSS variables.

---

## Auth & First-Run Flow

1. User installs extension, opens the panel.
2. **Welcome screen** shown with "Connect GitHub" button.
3. Clicking triggers `vscode.authentication.getSession()` — browser opens to GitHub OAuth page.
4. User approves; VS Code receives the token and stores it in secret storage.
5. One-time prompt: enter GitHub org or username. Saved to VS Code settings.
6. Panel loads; first data fetch runs immediately.

On subsequent launches: token retrieved silently from secret storage, no re-auth needed.

---

## Refresh Strategy

| Trigger | Behavior |
|---|---|
| Auto (every 2 min) | Background fetch; checks cache first; re-renders WebView only if data changed |
| Manual (refresh button) | Full fetch, bypasses cache |
| Tab switch (Daily → Weekly) | Checks cache; fetches only if stale |
| VS Code startup | Loads cache if < 2 min old; otherwise fetches immediately |

**Rate limits:** At 2-minute intervals with ~5 API calls per refresh, each user makes ~150 GitHub API calls/hour — well within GitHub's 5,000 authenticated calls/hour limit.

---

## Distribution

- **Now:** Packaged as a `.vsix` file, shared and installed manually.
- **Later:** Publishable to the VS Code Marketplace by adding a `publisher` field to `package.json` and running `vsce publish`. No architectural changes required.

---

## Extensibility (Org Scale)

| Concern | How it's handled |
|---|---|
| New data sources (Jira, Tempo) | Add a new `Provider` class implementing the shared interface; panel renders its cards automatically |
| Team/org dashboard view | GitHub org setting already scopes to an org; a future aggregated view queries same API with broader permissions |
| Multi-user auth | `vscode.authentication` handles multiple accounts natively; OAuth scopes already set for org-level repo access |

---

## Out of Scope (This Phase)

- Jira, Tempo integrations (listed as future work in requirements)
- Team leaderboard or cross-user comparison views
- Hosted backend or centralized data aggregation
- Mobile or browser access
