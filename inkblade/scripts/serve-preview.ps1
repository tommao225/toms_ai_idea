# 后台启动 inkblade 的静态预览服务；由计划任务在登录时调用。
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$node = "C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
$vite = Join-Path $root "node_modules\vite\bin\vite.js"

$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "preview.log"
"[$(Get-Date -Format s)] start preview" | Out-File -Append -Encoding utf8 $log

# 直接运行 vite，避免 pnpm 子进程找不到 node。
& $node $vite preview --host 127.0.0.1 --port 4173 --strictPort *>> $log
