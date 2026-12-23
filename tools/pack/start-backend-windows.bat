@echo off
cd /d "%~dp0"
set "N=node"
if exist "node\node.exe" set "N=%~dp0node\node.exe"
"%N%" start.js
pause
