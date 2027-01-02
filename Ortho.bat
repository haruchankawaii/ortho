@echo off
setlocal
set "studio=%~dp0OrthoStudio.exe"
if exist "%studio%" goto launch
set "studio=%~dp0dist\OrthoStudio.exe"
if exist "%studio%" goto launch
if not exist "%~dp0scripts\build-desktop.ps1" goto missing
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-desktop.ps1"
if errorlevel 1 goto missing
:launch
if "%~1"=="" (
    start "" "%studio%"
) else (
    start "" "%studio%" "%~f1"
)
exit /b 0
:missing
echo OrthoStudio.exe belum tersedia. Periksa Blood 0.0.30 dan LLVM lalu jalankan scripts\build-desktop.ps1.
pause
exit /b 1
