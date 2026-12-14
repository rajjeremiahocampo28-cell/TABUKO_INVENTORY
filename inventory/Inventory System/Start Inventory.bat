@echo off
cd /d "%~dp0"
echo Starting Tabuko Inventory...
echo Leave this window open. Closing it stops the database.
echo.
node server.js
if errorlevel 1 (
  echo.
  echo Could not start. Install Node.js, then double-click this file again.
  pause
)
