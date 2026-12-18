@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Vu Dat - Tro ly dang bai
echo Dang mo tro ly Vu Dat. Dong tab Tro ly de thoat.
if exist "%~dp0runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo May nay chua co Node.js. Hay cai Node.js 24.
  pause
  exit /b 1
)
if not exist "node_modules\playwright-core\package.json" (
  echo Thieu thu vien. Hay giai nen toan bo file ZIP truoc khi chay.
  pause
  exit /b 1
)
node.exe app.cjs
if errorlevel 1 pause
