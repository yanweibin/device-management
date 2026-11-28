# 设备管理系统 - 启动后端（控制台实时日志版）
# 用法：powershell -ExecutionPolicy Bypass -File "H:\设备管理\start-backend.ps1"
# 说明：控制台实时滚动显示 Spring Boot 日志，同时写入 backend\backend.log

$ErrorActionPreference = "Stop"

# 设置环境变量（从系统环境变量读取，避免密钥明文入库）
# 如未配置，请参考「启动指南.md」先设置 JASYPT_ENCRYPTOR_PASSWORD 与 FILE_UPLOAD_DIR
if (-not $env:JASYPT_ENCRYPTOR_PASSWORD) {
    Write-Host "错误：未设置环境变量 JASYPT_ENCRYPTOR_PASSWORD" -ForegroundColor Red
    Write-Host "请先执行（PowerShell，仅需一次）：" -ForegroundColor Yellow
    Write-Host '  [Environment]::SetEnvironmentVariable("JASYPT_ENCRYPTOR_PASSWORD","<你的密钥>","User")' -ForegroundColor Yellow
    Write-Host '  [Environment]::SetEnvironmentVariable("FILE_UPLOAD_DIR","H:\设备管理\uploads","User")' -ForegroundColor Yellow
    Write-Host "然后重新打开本窗口。" -ForegroundColor Yellow
    exit 1
}
if (-not $env:FILE_UPLOAD_DIR) {
    $env:FILE_UPLOAD_DIR = "H:\设备管理\uploads"
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  设备管理系统 - 启动后端" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# 检查并结束占用 8080 端口的后端进程
# 注意：netstat 会对同一 PID 输出多行（IPv4/IPv6），必须去重；
#       进程可能已被结束，Stop-Process 需容错，否则会中断后续启动。
Write-Host "[1/2] 正在检查并停止占用 8080 端口的后端进程..."
$lines = netstat -ano | Select-String ":8080\s+.*LISTENING"
$targetPids = @()
foreach ($line in $lines) {
    if ($line -match "\s+(\d+)\s*$") {
        $targetPids += [int]$matches[1]
    }
}
$targetPids = $targetPids | Sort-Object -Unique
$found = $false
foreach ($targetPid in $targetPids) {
    $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
    if ($proc) {
        Write-Host "        结束进程 PID: $targetPid ($($proc.ProcessName))"
        Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue
        $found = $true
    }
}
if (-not $found) {
    Write-Host "        8080 端口未被占用"
}
Write-Host ""

# 启动后端
Write-Host "[2/2] 正在启动后端服务..."
$backendDir = "H:\设备管理\backend"
$jarPath = Join-Path $backendDir "target\device-management-1.0.0.jar"
$logPath = Join-Path $backendDir "backend.log"
Set-Location -Path $backendDir
Write-Host "        日志将实时打印在本窗口，并同步写入：$logPath" -ForegroundColor Yellow
Write-Host "        看到 Started DeviceManagementApplication 即启动成功，然后访问 http://192.168.1.102:3000" -ForegroundColor Yellow
Write-Host "        提示：鼠标选中窗口文字会暂停日志输出，按 Enter 或 Esc 恢复" -ForegroundColor DarkGray
Write-Host ""

# 使用打包后的 jar 启动：控制台实时输出 + Tee-Object 同步写日志文件
& java -jar $jarPath | Tee-Object -FilePath $logPath

Write-Host ""
Write-Host "后端进程已退出，按任意键关闭窗口..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
