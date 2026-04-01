# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Project Does

`user-status` is a daily Git statistics tracker. It scans a base directory for all Git repositories (up to 4 levels deep), collects commit activity and line changes for a given date, and displays color-coded summaries per repo plus grand totals.

## Running the Scripts

```bat
:: Windows Batch wrapper (bypasses execution policy)
daily-git-stats.bat
```

```powershell
:: Run directly with optional parameters
powershell -ExecutionPolicy Bypass -File daily-git-stats.ps1
powershell -ExecutionPolicy Bypass -File daily-git-stats.ps1 -Date "2026-03-25" -BaseDir "C:\Dev"
```

Parameters:
- `-Date` — target date in `yyyy-MM-dd` format (default: today)
- `-BaseDir` — root directory to scan for Git repos (default: `C:\Vectors`)

## Architecture

Two files, no build process:

- `daily-git-stats.bat` — thin wrapper that calls `daily-git-stats.ps1` with `ExecutionPolicy Bypass`
- `daily-git-stats.ps1` — all logic lives here

**Script flow:**
1. Parse `-Date` and `-BaseDir` parameters
2. Convert date to `--since`/`--until` timestamps for `git log`
3. Recursively find all `.git` directories via `Get-ChildItem -Depth 4`
4. For each repo: count commits and parse `git log --numstat` for insertions/deletions
5. Print color-coded per-repo results (Cyan headers, Yellow repo names, Green adds, Red deletes)
6. Print grand totals across all active repos

## Dependencies

- Git CLI must be on `PATH`
- PowerShell 5.0+
- Windows only
