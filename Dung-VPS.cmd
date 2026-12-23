@echo off
cd /d "%~dp0"
"runtime\node.exe" app.cjs --stop-daemon
if errorlevel 1 (echo Khong gui duoc yeu cau dung.) else (echo Da yeu cau dung ban VPS sau khi hoan tat cong viec. Cho it nhat 10 giay.)
pause
