@echo off
setlocal
cd /d "%~dp0.."
if not exist ".local-run\upload-diagnostic" mkdir ".local-run\upload-diagnostic"
dotnet build webAI\webAI.csproj -p:UseAppHost=false -o .local-run\upload-diagnostic\web
if errorlevel 1 goto build_failed
echo.
echo Open http://localhost:5132 and reproduce the upload error.
echo Keep this window open. Press Ctrl+C here to stop after testing.
echo Log: %CD%\.local-run\upload-diagnostic\web.log
pushd webAI
dotnet ..\.local-run\upload-diagnostic\web\webAI.dll --urls http://localhost:5132 --environment Development --Logging:LogLevel:Microsoft.AspNetCore=Information > ..\.local-run\upload-diagnostic\web.log 2>&1
set "uploadExit=%ERRORLEVEL%"
popd
echo Web process exit code: %uploadExit%>> .local-run\upload-diagnostic\web.log
type .local-run\upload-diagnostic\web.log
echo.
echo Send the last lines of the log above if upload failed.
pause
exit /b %uploadExit%
:build_failed
echo Build failed. Close the web debug session and try again.
pause
exit /b 1
