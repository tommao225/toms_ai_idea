@echo off
rem Workspace service launcher: runs any vite project under this repo in the background.
rem Double-click to list projects; or: serve.cmd <project> [start|stop|status|logs|restart]
rem Options: -Mode dev|preview   -Port <n>   -Open
setlocal
set "ROOT=%~dp0"
set "PS1=%ROOT%serve.ps1"

if not exist "%PS1%" (
    echo [error] serve.ps1 not found next to this launcher.
    pause
    exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PS1%" %*
set "CODE=%ERRORLEVEL%"

if "%~1"=="" (
    echo.
    pause
    exit /b %CODE%
)
if not "%CODE%"=="0" (
    echo.
    echo [error] failed.
    pause
)
exit /b %CODE%
