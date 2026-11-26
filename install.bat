@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto node_error
node -e "const [major, minor]=process.versions.node.split('.').map(Number); process.exit(major===24 && minor>=17 ? 0 : 1)"
if errorlevel 1 goto node_error
call npm ci --no-audit --no-fund
if errorlevel 1 goto install_error
if not exist .env copy .env.example .env >nul
if not exist .env goto install_error
echo Installed. Fill in .env, then run start.bat.
pause
exit /b 0

:node_error
echo Install Node.js 24 LTS, version 24.17 or newer in the 24.x series, from https://nodejs.org/
pause
exit /b 1

:install_error
echo Installation failed. Check the npm output above and your internet connection.
pause
exit /b 1
