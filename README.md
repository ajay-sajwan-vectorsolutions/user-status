# User Status

A developer productivity tracker that surfaces your daily Git statistics across all repositories. Planned to grow into a VS Code extension showing Git commits, Claude Code usage, and more — all in one place.

## What It Does

Scans a base directory for all Git repositories (up to 4 levels deep) and reports commit activity and line changes for a given date, with color-coded output per repo and grand totals.

## Quick Start

```bat
:: Windows — run the batch wrapper
daily-git-stats.bat
```

```powershell
:: Or call the script directly
powershell -ExecutionPolicy Bypass -File daily-git-stats.ps1

:: With optional parameters
powershell -ExecutionPolicy Bypass -File daily-git-stats.ps1 -Date "2026-03-25" -BaseDir "C:\Dev"
```

### Parameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| `-Date` | Today | Target date in `yyyy-MM-dd` format |
| `-BaseDir` | `C:\Vectors` | Root directory to scan for Git repos |

### Example Output

```
============================================================
  DAILY GIT STATS -- 2026-04-01
============================================================

  [user-status]
    Commits    : 3
    Insertions : +120
    Deletions  : -45
    Net        : +75

============================================================
  GRAND TOTAL (1 repo(s) active today)
============================================================
  Insertions : +120
  Deletions  : -45
  Net lines  :  +75
============================================================
```

## Requirements

- Windows (PowerShell 5.0+)
- Git CLI on `PATH`

## Roadmap

The PowerShell script is the starting point. The full vision is a VS Code extension (in progress on the `feature/vscode-extension` branch) that shows:

- **Git** — daily, weekly, and monthly commits, lines changed, repos worked, PRs approved
- **Claude Code** — tokens used, cost, sessions, remaining context
- **Jira / Tempo** — hours logged, tickets worked (future)
