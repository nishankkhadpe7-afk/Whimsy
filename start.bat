@echo off
setlocal
cd /d "%~dp0"
if not exist .env goto missing
if not exist node_modules\discord.js\package.json goto missing
echo Starting the bot. Run npm run register once before using slash commands.
call npm start
set "BOT_EXIT=%ERRORLEVEL%"
pause
exit /b %BOT_EXIT%

:missing
echo Run install.bat and fill in .env first.
pause
exit /b 1
