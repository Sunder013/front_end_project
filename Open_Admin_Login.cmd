@echo off
setlocal
if exist "%~dp0backend\data\admin-login.txt" (
  notepad.exe "%~dp0backend\data\admin-login.txt"
) else (
  echo Run Start_Sentriova.cmd first and wait for the workspace to open.
  pause
)
