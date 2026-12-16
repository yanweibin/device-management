@echo off
chcp 65001 >nul
echo ========================================
echo 设备管理系统 - 前端服务启动
echo ========================================
echo.

rem 必须先进入前端目录：package.json 与 node_modules 都在 frontend\ 下
cd /d "H:\设备管理\frontend"
if errorlevel 1 (
    echo 错误：找不到前端目录 H:\设备管理\frontend
    pause
    exit /b 1
)

echo 当前目录：%cd%
echo 正在检查npm依赖...
if not exist "node_modules" (
    echo npm依赖未安装,正在安装...
    npm install
    if errorlevel 1 (
        echo 依赖安装失败，请检查网络或使用 npm install --registry=https://registry.npmmirror.com
        pause
        exit /b 1
    )
    echo.
)
echo 正在启动前端开发服务器...
echo.
npm run dev
pause
