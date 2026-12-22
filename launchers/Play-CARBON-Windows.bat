@echo off
setlocal
set "GAME_FILE=%~dp0CARBON.html"
set "GAME_URL=file:///%GAME_FILE:\=/%"

:: Launch CARBON in frameless native desktop app mode (Edge or Chrome)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="%GAME_URL%" --window-size=1440,900
  exit /b 0
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app="%GAME_URL%" --window-size=1440,900
  exit /b 0
)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app="%GAME_URL%" --window-size=1440,900
  exit /b 0
)
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
  start "" "%LocalAppData%\Google\Chrome\Application\chrome.exe" --app="%GAME_URL%" --window-size=1440,900
  exit /b 0
)

:: Fallback to default browser
start "" "%GAME_FILE%"
