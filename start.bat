@echo off
setlocal
cd /d "%~dp0"
title thermowavetherapy launcher

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is required. Install it from https://nodejs.org/ and try again.
  echo.
  pause
  exit /b 1
)

where ngrok >nul 2>nul
if errorlevel 1 (
  echo.
  echo ngrok is required. Install it from https://ngrok.com/download and try again.
  echo.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
pause
