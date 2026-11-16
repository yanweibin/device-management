@echo off
:: 双击包装器：调用 PowerShell 脚本重启后端
powershell -ExecutionPolicy Bypass -NoExit -File "%~dp0restart-backend.ps1"
