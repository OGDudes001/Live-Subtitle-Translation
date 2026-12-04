@echo off
setlocal
where node.exe >nul 2>&1
if errorlevel 1 (
    for /f "usebackq delims=" %%N in (`powershell.exe -NoProfile -Command "$packages = @(Get-AppxPackage 'OpenAI.CodexPrimaryRuntime*'); if ($packages.Count) { Join-Path $packages[0].InstallLocation 'dependencies\node\bin\node.exe' }"`) do set "CAPTION_NODE=%%N"
) else (
    set "CAPTION_NODE=node.exe"
)
if not defined CAPTION_NODE (
    echo Node.js is needed to launch the Windows caption overlay.
    pause
    exit /b 1
)
"%CAPTION_NODE%" "%~dp0launch-subtitles.cjs"
if errorlevel 1 pause
