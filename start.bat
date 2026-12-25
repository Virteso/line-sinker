@echo off
rem Starts line-sinker with Bun. Usage: start.bat [port]
cd /d "%~dp0"

where bun >nul 2>nul && goto bun
if exist "%USERPROFILE%\.bun\bin\bun.exe" goto userbun
echo Bun not found. Install Bun from https://bun.sh or using other methods and try again.
echo You can also open index.html directly. Everything except publishing works.
goto stopped

:bun
call bun server.ts %*
goto stopped

:userbun
"%USERPROFILE%\.bun\bin\bun.exe" server.ts %*

:stopped
rem Keep the window open so messages can be read after a double-click.
pause
