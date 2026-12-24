@echo off
title ReviewPilot Launcher
echo ===================================================
echo           Launching ReviewPilot Full Stack
echo ===================================================
echo.
echo Starting Backend API Server (Port 5000)...
start "ReviewPilot Backend" cmd /k "npm run server"

echo Starting Frontend Vite Client (Port 3000)...
start "ReviewPilot Frontend" cmd /k "npm --prefix client run dev"

echo.
echo ===================================================
echo Backend:  http://localhost:5000/
echo Frontend: http://localhost:3000/
echo ===================================================
pause
