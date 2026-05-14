@echo off
setlocal enabledelayedexpansion
title RankForge SEO Audit Launcher

echo ==============================================
echo       RankForge SEO Audit Tool Launcher      
echo ==============================================
echo.

:: 1. ENVIRONMENT CHECK
echo [1/5] Checking environment...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed. Please install Node.js to run this tool.
    pause
    exit /b
)
where npm >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] npm is not installed. Please install Node.js to run this tool.
    pause
    exit /b
)

:: 2. PROJECT VALIDATION
echo [2/5] Validating project directory...
if not exist "package.json" (
    echo [ERROR] Project not found. Please run this file inside the project folder.
    pause
    exit /b
)

:: 3. PORT CHECK
echo [3/5] Checking port 3000...
netstat -ano | find "LISTENING" | find ":3000 " >nul
if %errorlevel% equ 0 (
    echo [ERROR] Port 3000 is already in use. Please close the application using it.
    pause
    exit /b
)

:: 4. SERVER START
echo [4/5] Starting server...
:: Starts the server in a completely new window that stays open
start "SEO Audit Server" cmd /k "npm run dev"

:: 5. SERVER READINESS CHECK
echo [5/5] Waiting for app to be ready (this may take a few moments)...
set MAX_RETRIES=60
set ATTEMPTS=0

:loop
if !ATTEMPTS! geq !MAX_RETRIES! (
    echo [ERROR] Server did not start within 60 seconds. Please check the server window for errors.
    pause
    exit /b
)

:: Use built-in curl to check if the server is accepting connections
curl.exe -s -o nul http://localhost:3000
if %errorlevel% equ 0 (
    echo [SUCCESS] Server is ready!
    goto ready
) else (
    set /a ATTEMPTS+=1
    :: Wait 1 second before retrying
    timeout /t 1 /nobreak >nul
    goto loop
)

:ready
:: 6. BROWSER HANDLING
echo.
echo ==============================================
echo Press 1 to open in your Default Browser
echo Press 2 to open in Google Chrome
echo ==============================================
echo.
set /p browserChoice="Select browser (1 or 2): "

echo Opening browser...
if "%browserChoice%"=="2" (
    start chrome http://localhost:3000 2>nul
    if !errorlevel! neq 0 (
        echo [WARNING] Chrome not found, falling back to default browser...
        start http://localhost:3000
    )
) else (
    start http://localhost:3000
)

echo.
echo ==============================================
echo Launcher finished. You can now close this window.
echo IMPORTANT: Keep the "SEO Audit Server" window OPEN while using the tool!
echo ==============================================
echo.
pause
