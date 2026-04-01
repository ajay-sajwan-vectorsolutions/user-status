param(
    [string]$Date = (Get-Date -Format "yyyy-MM-dd"),
    [string]$BaseDir = "C:\Vectors"
)

$since = "$Date 00:00:00"
$until = "$Date 23:59:59"

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  DAILY GIT STATS -- $Date" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

$grandAdd = 0
$grandDel = 0
$activeRepos = 0

# Find all git repos under BaseDir (up to 4 levels deep)
$repos = Get-ChildItem -Path $BaseDir -Recurse -Depth 4 -Filter ".git" -Directory -Force -ErrorAction SilentlyContinue |
         Select-Object -ExpandProperty Parent

foreach ($repo in $repos) {
    $repoPath = $repo.FullName
    $repoName = $repo.Name

    # Get commits for today
    $commits = & git -C $repoPath log "--since=$since" "--until=$until" --oneline 2>$null
    if (-not $commits) { continue }

    $commitCount = @($commits).Count

    # Get numstat lines
    $numstat = & git -C $repoPath log "--since=$since" "--until=$until" --numstat --format="" 2>$null

    $additions = 0
    $deletions = 0

    foreach ($line in $numstat) {
        if ($line -match "^(\d+)\s+(\d+)\s+") {
            $additions += [int]$Matches[1]
            $deletions += [int]$Matches[2]
        }
    }

    $net = $additions - $deletions
    $netStr = if ($net -ge 0) { "+$net" } else { "$net" }

    Write-Host "  [$repoName]" -ForegroundColor Yellow
    Write-Host "    Commits    : $commitCount"
    Write-Host "    Insertions : +$additions" -ForegroundColor Green
    Write-Host "    Deletions  : -$deletions" -ForegroundColor Red
    Write-Host "    Net        : $netStr"

    # Show per-commit summary
    foreach ($commit in @($commits)) {
        Write-Host "      $commit" -ForegroundColor DarkGray
    }
    Write-Host ""

    $grandAdd += $additions
    $grandDel += $deletions
    $activeRepos++
}

if ($activeRepos -eq 0) {
    Write-Host "  No commits found today across any repo." -ForegroundColor DarkYellow
    Write-Host ""
}

$grandNet = $grandAdd - $grandDel
$grandNetStr = if ($grandNet -ge 0) { "+$grandNet" } else { "$grandNet" }

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  GRAND TOTAL ($activeRepos repo(s) active today)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Insertions : +$grandAdd" -ForegroundColor Green
Write-Host "  Deletions  : -$grandDel" -ForegroundColor Red
Write-Host "  Net lines  :  $grandNetStr"
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
