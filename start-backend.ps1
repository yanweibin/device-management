# 设备管理系统 - 启动后端
# 用法：powershell -ExecutionPolicy Bypass -File "H:\设备管理\start-backend.ps1"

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

# 输出标题
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  设备管理系统 - 启动后端" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# 检查并结束占用 8080 端口的后端进程
Write-Host "[1/2] 正在检查并停止占用 8080 端口的后端进程..."
$found = $false
$lines = netstat -ano | Select-String ":8080\s+.*LISTENING"
foreach ($line in $lines) {
    if ($line -match "\s+(\d+)\s*$") {
        $targetPid = [int]$matches[1]
        $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
        if ($proc) {
            Write-Host "        结束进程 PID: $targetPid ($($proc.ProcessName))"
            Stop-Process -Id $targetPid -Force
            $found = $true
        }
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
Write-Host "        提示：后端启动日志已重定向到文件，此窗口不会滚动显示日志" -ForegroundColor Yellow
Write-Host "        日志文件：$logPath" -ForegroundColor Yellow
Write-Host "        请等待约 10 秒，然后访问 http://192.168.1.102:8080 验证是否启动成功" -ForegroundColor Yellow
Write-Host ""
# 使用打包后的 jar 启动，并把日志重定向到文件（避免控制台输出阻塞导致导出接口挂起）
& java -jar $jarPath *> $logPath

Write-Host ""
Write-Host "后端进程已退出，按任意键关闭窗口..."
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
