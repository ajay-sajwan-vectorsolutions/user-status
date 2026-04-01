@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0daily-git-stats.ps1"
pause
