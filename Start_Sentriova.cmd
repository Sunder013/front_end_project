@echo off
setlocal
title Sentriova AI - Local workspace
pushd "%~dp0"
if exist "runtime\python.exe" (
  "runtime\python.exe" -E -s "backend\launch_demo.py" %*
) else if exist "backend\.venv\Scripts\python.exe" (
  "backend\.venv\Scripts\python.exe" "backend\launch_demo.py" %*
) else (
  echo Python runtime is missing. Extract all folders from the Windows release ZIP.
  popd
  pause
  exit /b 1
)
set "sentriova_exit=%errorlevel%"
popd
if not "%sentriova_exit%"=="0" pause
exit /b %sentriova_exit%
