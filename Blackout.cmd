@echo off
cd /d "%~dp0"
node app/desktop.mjs
if errorlevel 1 pause
