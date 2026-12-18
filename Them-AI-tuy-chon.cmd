@echo off
setlocal
title Vu Dat - AI viet lai tren may
echo Day la tinh nang tuy chon. Soan nhanh va dang bai van dung duoc khi bo qua.
echo.
set "VDOLLAMA=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"
if exist "%VDOLLAMA%" goto model
where.exe ollama.exe >nul 2>nul
if not errorlevel 1 (
 set "VDOLLAMA=ollama.exe"
 goto model
)
echo May nay chua co Ollama. Can cai Ollama de dung AI viet lai tren may.
echo Trang chinh thuc https://ollama.com/download/windows
choice /C YN /M "Mo trang tai Ollama? Cai xong hay mo lai tep nay"
if errorlevel 2 exit /b 0
start "" "https://ollama.com/download/windows"
exit /b 0
:model
echo Tai mo hinh Qwen3 1.7B ve may, dung luong khoang 1.4 GB.
echo https://ollama.com/library/qwen3:1.7b
choice /C YN /M "Tai mo hinh ngay"
if errorlevel 2 exit /b 0
"%VDOLLAMA%" pull qwen3:1.7b
if errorlevel 1 (
 echo Khong tai duoc. Kiem tra ket noi mang va mo Ollama truoc roi thu lai.
 pause
 exit /b 1
)
echo Da xong. Trong tro ly Vu Dat, bam AI tren may va chon qwen3:1.7b.
pause
