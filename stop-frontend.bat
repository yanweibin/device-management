@echo off
chcp 65001 >nul
echo ========================================
echo 设备管理系统 - 停止前端服务
echo ========================================
echo.
powershell -ExecutionPolicy Bypass -File "%~dp0stop-frontend.ps1"
