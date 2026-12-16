# 设备管理系统 - 停止后端
# 用法：powershell -ExecutionPolicy Bypass -File "H:\设备管理\stop-backend.ps1"
# 指定端口：... -File "...\stop-backend.ps1" -Port 8081

param([int]$Port = 8080)

$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  设备管理系统 - 停止后端" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "正在查找占用 $Port 端口的后端进程..."
$found = $false
$lines = netstat -ano | Select-String ":$Port\s+.*LISTENING"
foreach ($line in $lines) {
    if ($line -match "\s+(\d+)\s*$") {
        # 注意：不能用 $pid，PowerShell 的 $PID 是只读自动变量，赋值会抛错终止脚本
        $targetPid = [int]$matches[1]
        if ($targetPid -le 4) { continue }
        $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
        if ($proc) {
            Write-Host "        结束进程 PID: $targetPid ($($proc.ProcessName))"
            Stop-Process -Id $targetPid -Force -ErrorAction Stop
            $found = $true
        }
    }
}

if (-not $found) {
    Write-Host "        $Port 端口未被占用，没有运行中的后端"
} else {
    Write-Host "        后端已停止"
}

Write-Host ""
Write-Host "按任意键关闭窗口..."
# 双击运行时暂停；命令行/自动化调用时忽略不支持 ReadKey 的情况
try { $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown") } catch { }
