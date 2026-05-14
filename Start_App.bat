@echo off
echo Starting Resumely SaaS Builder...
echo.
if not exist "node_modules" (
    echo Error: node_modules not found. Please make sure you are in the correct folder.
    pause
    exit
)
.\node_modules\.bin\vite.cmd
pause
