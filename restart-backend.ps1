# 设备管理系统 - 重启后端
# 用法：powershell -ExecutionPolicy Bypass -File "H:\设备管理\restart-backend.ps1"

$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  设备管理系统 - 重启后端" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[1/2] 正在停止后端..."
& "H:\设备管理\stop-backend.ps1"

Write-Host ""
Write-Host "[2/2] 正在重新启动后端..."
Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-File", "H:\设备管理\start-backend.ps1"

Write-Host "        启动窗口已打开"
Write-Host ""
Write-Host "按任意键关闭此窗口..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
