@echo off
cd /d "%~dp0"
"%~dp0runtime\node.exe" "%~dp0app.cjs" --draft-only --folder-draft
if errorlevel 1 pause
