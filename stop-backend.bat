@echo off
chcp 65001 >nul
:: 双击入口：实际停止逻辑由同目录的 stop-backend.ps1 完成
powershell -ExecutionPolicy Bypass -File "%~dp0stop-backend.ps1"
