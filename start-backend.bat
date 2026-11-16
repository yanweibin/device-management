@echo off
:: 双击包装器：调用 PowerShell 脚本启动后端
powershell -ExecutionPolicy Bypass -NoExit -File "%~dp0start-backend.ps1"
