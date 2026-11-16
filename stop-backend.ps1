# 设备管理系统 - 停止后端
# 用法：powershell -ExecutionPolicy Bypass -File "H:\设备管理\stop-backend.ps1"

$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  设备管理系统 - 停止后端" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "正在查找占用 8080 端口的后端进程..."
$found = $false
$lines = netstat -ano | Select-String ":8080\s+.*LISTENING"
foreach ($line in $lines) {
    if ($line -match "\s+(\d+)\s*$") {
        $pid = [int]$matches[1]
        $proc = Get-Process -Id $pid -ErrorAction SilentlyContinue
        if ($proc) {
            Write-Host "        结束进程 PID: $pid ($($proc.ProcessName))"
            Stop-Process -Id $pid -Force
            if (-not $?) {
                Write-Host "        [失败] 无法结束进程 $pid，请以管理员身份运行此脚本" -ForegroundColor Red
                exit 1
            }
            $found = $true
        }
    }
}

if (-not $found) {
    Write-Host "        8080 端口未被占用，没有运行中的后端"
} else {
    Write-Host "        后端已停止"
}

Write-Host ""
Write-Host "按任意键关闭窗口..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
