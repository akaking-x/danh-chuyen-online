@echo off
chcp 65001 >nul 2>&1
setlocal EnableDelayedExpansion

:: ============================================================
:: ĐÁNH CHUYỀN ONLINE — Setup & Run Script (Windows)
:: Bao gồm Cloudflare Tunnel để test trên điện thoại
:: ============================================================

echo.
echo   🎋 ═══════════════════════════════════════════ 🎋
echo        ĐÁNH CHUYỀN ONLINE — Setup ^& Run
echo        Trò chơi dân gian Việt Nam multiplayer
echo   🎋 ═══════════════════════════════════════════ 🎋
echo.

:: Xác định thư mục dự án (parent của scripts/)
cd /d "%~dp0\.."
set "PROJECT_DIR=%cd%"

:: ─── Step 1: Install dependencies ────────────────────────────

echo [1/5] Cài đặt dependencies...

call npm install --silent 2>nul

cd server
call npm install --silent 2>nul
cd ..

cd client
call npm install --silent 2>nul
cd ..

echo   ✓ Dependencies đã cài xong

:: ─── Step 2: Check cloudflared ───────────────────────────────

echo [2/5] Kiểm tra Cloudflare Tunnel...

where cloudflared >nul 2>&1
if %errorlevel% neq 0 (
    echo   → cloudflared chưa có, đang tải...
    
    :: Tải cloudflared cho Windows
    curl -sL -o "%TEMP%\cloudflared.exe" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
    
    if exist "%TEMP%\cloudflared.exe" (
        :: Copy vào thư mục dự án hoặc PATH
        if not exist "%PROJECT_DIR%\bin" mkdir "%PROJECT_DIR%\bin"
        copy /Y "%TEMP%\cloudflared.exe" "%PROJECT_DIR%\bin\cloudflared.exe" >nul
        set "PATH=%PROJECT_DIR%\bin;%PATH%"
        echo   ✓ cloudflared đã tải vào bin\cloudflared.exe
    ) else (
        echo   ✗ Không tải được cloudflared
        echo   → Tải thủ công: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
    )
) else (
    echo   ✓ cloudflared đã có sẵn
)

:: ─── Step 3: Build client ────────────────────────────────────

echo [3/5] Build client...

cd client
call npx vite build --outDir dist 2>nul
cd ..

echo   ✓ Client build xong

:: ─── Step 4: Start server ────────────────────────────────────

echo [4/5] Khởi động server...

cd server
start /B "DanhChuyenServer" cmd /c "npx tsx src/index.ts"
cd ..

:: Đợi server khởi động
timeout /t 3 /nobreak >nul

echo   ✓ Server chạy tại http://localhost:3456

:: ─── Step 5: Start Cloudflare Tunnel ─────────────────────────

echo [5/5] Mở Cloudflare Tunnel...
echo.
echo   ╔═══════════════════════════════════════════════╗
echo   ║  Đợi vài giây để lấy URL public...            ║
echo   ║  URL sẽ hiện bên dưới, dùng để test trên ĐT   ║
echo   ║  Nhấn Ctrl+C để dừng tunnel, đóng cửa sổ      ║
echo   ║  để dừng server                                ║
echo   ╚═══════════════════════════════════════════════╝
echo.

where cloudflared >nul 2>&1
if %errorlevel% equ 0 (
    cloudflared tunnel --url http://localhost:3456
) else if exist "%PROJECT_DIR%\bin\cloudflared.exe" (
    "%PROJECT_DIR%\bin\cloudflared.exe" tunnel --url http://localhost:3456
) else (
    echo   ⚠ cloudflared không tìm thấy, bỏ qua tunnel
    echo   → Truy cập trực tiếp: http://localhost:3456
    echo.
    echo   Nhấn phím bất kỳ để dừng server...
    pause >nul
)

:: Cleanup: kill server khi tunnel dừng
taskkill /FI "WINDOWTITLE eq DanhChuyenServer" /F >nul 2>&1
echo.
echo ✓ Đã dừng tất cả

endlocal
