@echo off
:: 双击包装器：调用 PowerShell 脚本停止后端
powershell -ExecutionPolicy Bypass -NoExit -File "%~dp0stop-backend.ps1"
