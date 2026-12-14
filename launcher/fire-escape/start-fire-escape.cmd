@echo off
cd /d "%~dp0"
node "%~dp0serve-fire-escape.cjs"
if errorlevel 1 pause
