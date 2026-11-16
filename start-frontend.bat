@echo off
chcp 65001 >nul
echo ========================================
echo 设备管理系统 - 前端服务启动
echo ========================================
echo.
echo 正在检查npm依赖...
if not exist "node_modules" (
    echo npm依赖未安装,正在安装...
    npm install
    echo.
)
echo 正在启动前端开发服务器...
echo.
cd H:\设备管理\frontend
npm run dev
pause
