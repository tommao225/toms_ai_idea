# 工作区服务启动器：后台启动任意 vite 项目，并管起来（启动/停止/状态/日志）。
# 放在仓库根，是因为它不针对某一个项目：项目用目录名指定，端口用 -Port 指定。
# 用法：
#   serve.cmd                      列出可启动的项目
#   serve.cmd <项目> [start|stop|status|logs|restart] [-Mode dev] [-Port 端口] [-Open]
# 运行时文件在 <项目>\.run\（serve.json 与 logs\），不进版本库。
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string]$Project,

    [Parameter(Position = 1)]
    [ValidateSet('start', 'stop', 'restart', 'status', 'logs')]
    [string]$Action = 'start',

    [ValidateSet('dev', 'preview')]
    [string]$Mode = 'preview',

    # 0 = 按模式取默认端口（preview 4173、dev 5173），被占用时自动往后找。
    [int]$Port = 0,

    [string]$Address = '127.0.0.1',
    [int]$TimeoutSec = 300,
    [switch]$Open,
    [string]$NodePath
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot

function Write-Step([string]$Text) { Write-Host "[serve] $Text" }

function Resolve-NodeExe {
    if ($NodePath) {
        if (-not (Test-Path -LiteralPath $NodePath)) { throw "指定的 Node 不存在：$NodePath" }
        return (Resolve-Path -LiteralPath $NodePath).Path
    }
    $found = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { return $found.Source }

    $candidates = @()
    if ($env:ProgramFiles) { $candidates += Join-Path $env:ProgramFiles 'nodejs\node.exe' }
    if (${env:ProgramFiles(x86)}) { $candidates += Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe' }
    if ($env:LOCALAPPDATA) { $candidates += Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe' }
    if ($env:USERPROFILE) {
        $candidates += Join-Path $env:USERPROFILE 'scoop\shims\node.exe'
        $runtimes = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes'
        if (Test-Path -LiteralPath $runtimes) {
            $candidates += Get-ChildItem -LiteralPath $runtimes -Directory -ErrorAction SilentlyContinue |
                ForEach-Object { Join-Path $_.FullName 'dependencies\node\bin\node.exe' }
        }
    }
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) { return (Resolve-Path -LiteralPath $candidate).Path }
    }
    throw '找不到 Node.js。请装 Node 20+ 后重试，或用 -NodePath 指定 node.exe。'
}

function Invoke-Pnpm {
    param([string]$Node, [string[]]$PnpmArgs)

    $cmd = Get-Command pnpm -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd) {
        & $cmd.Source @PnpmArgs
        if ($LASTEXITCODE -ne 0) { throw "pnpm 执行失败（exit $LASTEXITCODE）。" }
        return
    }
    $pnpmMjs = $null
    if ($env:USERPROFILE) {
        $pattern = Join-Path $env:USERPROFILE '.dsh\dsh-runtimes\*\dependencies\pnpm\bin\pnpm.mjs'
        $pnpmMjs = Get-ChildItem -Path $pattern -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
    }
    if (-not $pnpmMjs) { throw '找不到 pnpm。请先安装 pnpm（或运行 corepack enable）再重试。' }
    & $Node $pnpmMjs @PnpmArgs
    if ($LASTEXITCODE -ne 0) { throw "pnpm 执行失败（exit $LASTEXITCODE）。" }
}

# 只认依赖里有 vite 的目录，别的目录把原因说清楚，不猜。
function Get-ProjectInfo([string]$Dir) {
    $manifestPath = Join-Path $Dir 'package.json'
    if (-not (Test-Path -LiteralPath $manifestPath)) { throw "不是 Node 项目（缺 package.json）：$Dir" }
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    $hasVite = $false
    foreach ($field in 'dependencies', 'devDependencies') {
        if ($manifest.PSObject.Properties.Name -contains $field -and
            $manifest.$field.PSObject.Properties.Name -contains 'vite') { $hasVite = $true }
    }
    if (-not $hasVite) { throw "依赖里没有 vite，启动器不管这个目录：$Dir" }

    [pscustomobject]@{
        name      = if ($manifest.name) { $manifest.name } else { Split-Path -Leaf $Dir }
        dir       = $Dir
        viteJs    = Join-Path $Dir 'node_modules\vite\bin\vite.js'
        distHtml  = Join-Path $Dir 'dist\index.html'
        stateFile = Join-Path $Dir '.run\serve.json'
        logDir    = Join-Path $Dir '.run\logs'
        outLog    = Join-Path $Dir '.run\logs\serve.out.log'
        errLog    = Join-Path $Dir '.run\logs\serve.err.log'
    }
}

function Resolve-Project([string]$Name) {
    if (-not $Name) { throw '没指定项目。用 serve.cmd 看可启动的项目。' }
    $dir = if ([System.IO.Path]::IsPathRooted($Name)) { $Name } else { Join-Path $Root $Name }
    if (-not (Test-Path -LiteralPath $dir)) { throw "没有这个目录：$dir" }
    Get-ProjectInfo (Resolve-Path -LiteralPath $dir).Path
}

function Get-ProjectList {
    Get-ChildItem -LiteralPath $Root -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'package.json') } |
        ForEach-Object { try { Get-ProjectInfo $_.FullName } catch { $null } } |
        Where-Object { $_ }
}

function Read-ServiceState($Info) {
    if (-not (Test-Path -LiteralPath $Info.stateFile)) { return $null }
    try { Get-Content -LiteralPath $Info.stateFile -Raw | ConvertFrom-Json } catch { $null }
}

function Save-ServiceState($Info, $State) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Info.stateFile) | Out-Null
    $State | ConvertTo-Json | Set-Content -LiteralPath $Info.stateFile -Encoding UTF8
}

function Clear-ServiceState($Info) {
    if (Test-Path -LiteralPath $Info.stateFile) { Remove-Item -LiteralPath $Info.stateFile -Force }
}

# PID 可能被系统复用，所以同时核对可执行文件路径。
function Get-ServiceProcess($Info) {
    $state = Read-ServiceState $Info
    if (-not $state -or -not $state.pid) { return $null }
    $proc = Get-Process -Id ([int]$state.pid) -ErrorAction SilentlyContinue
    if (-not $proc) { return $null }
    if ($state.node -and $proc.Path -and ($proc.Path -ne $state.node)) { return $null }
    $proc
}

function Test-PortOpen {
    param([string]$Target, [int]$TargetPort, [int]$TimeoutMs = 800)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $pending = $client.BeginConnect($Target, $TargetPort, $null, $null)
        if (-not $pending.AsyncWaitHandle.WaitOne($TimeoutMs)) { return $false }
        $client.EndConnect($pending)
        return $true
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

function Test-HttpOk {
    param([string]$Target)
    try { return ((Invoke-WebRequest -Uri $Target -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200) }
    catch { return $false }
}

function Get-LogTail {
    param([string]$File, [int]$Lines = 20)
    if (Test-Path -LiteralPath $File) { (Get-Content -LiteralPath $File -Tail $Lines -ErrorAction SilentlyContinue) -join "`n" }
}

function Show-ProjectList {
    $projects = @(Get-ProjectList)
    if (-not $projects) { Write-Step '没找到带 package.json + vite 的项目目录。'; return }
    Write-Step "可启动的项目（$Root）："
    foreach ($info in $projects) {
        $state = Read-ServiceState $info
        $status = if (Get-ServiceProcess $info) { "运行中 $($state.url)" } else { '未运行' }
        '{0,-12} {1}' -f (Split-Path -Leaf $info.dir), $status | Write-Host
    }
    Write-Step '启动：serve.cmd <项目名> [-Mode dev] [-Port 端口]'
}

function Stop-ProjectService($Info) {
    $state = Read-ServiceState $Info
    $proc = Get-ServiceProcess $Info
    if (-not $proc) {
        Clear-ServiceState $Info
        Write-Step "$($Info.name)：当前没有在运行。"
        return
    }
    Write-Step "$($Info.name)：停止 PID $($proc.Id)…"
    & taskkill.exe /F /T /PID $proc.Id 2>&1 | Out-Null
    Start-Sleep -Milliseconds 600
    if (Get-Process -Id $proc.Id -ErrorAction SilentlyContinue) {
        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    }
    Clear-ServiceState $Info
    Write-Step '已停止。'
}

function Start-ProjectService($Info) {
    $state = Read-ServiceState $Info
    $running = Get-ServiceProcess $Info
    if ($running) {
        Write-Step "$($Info.name)：已经在运行（PID $($running.Id)）：$($state.url)"
        Write-Step '要换端口或换模式，用 restart，或先 stop。'
        if ($Open) { Start-Process $state.url }
        return
    }
    if ($state) { Clear-ServiceState $Info; Write-Step '清掉了上次遗留的状态文件（进程已不在）。' }

    $node = Resolve-NodeExe
    # pnpm 的安装脚本和 node_modules\.bin 里的 shim 都靠 PATH 找 node；会话 PATH 里未必有。
    $nodeDir = Split-Path -Parent $node
    if (($env:PATH -split ';') -notcontains $nodeDir) { $env:PATH = "$nodeDir;$env:PATH" }

    if (-not (Test-Path -LiteralPath $Info.viteJs)) {
        Write-Step "$($Info.name)：依赖未安装，先跑 pnpm install。"
        Invoke-Pnpm -Node $node -PnpmArgs @('--dir', $Info.dir, 'install')
    }
    if ($Mode -eq 'preview' -and -not (Test-Path -LiteralPath $Info.distHtml)) {
        Write-Step "$($Info.name)：没有构建产物，先跑 pnpm build。"
        Invoke-Pnpm -Node $node -PnpmArgs @('--dir', $Info.dir, 'run', 'build')
    }

    $explicitPort = ($PSBoundParameters.ContainsKey('Port') -and $Port -gt 0)
    if ($Port -eq 0) { if ($Mode -eq 'dev') { $Port = 5173 } else { $Port = 4173 } }
    if (Test-PortOpen $Address $Port) {
        if ($explicitPort) { throw "端口 $Port 已经被占用。换一个 -Port 再试。" }
        $first = $Port
        while ((Test-PortOpen $Address $Port) -and ($Port -lt $first + 20)) { $Port++ }
        if (Test-PortOpen $Address $Port) { throw "从 $first 起的 20 个端口都被占用了。用 -Port 指定。" }
        Write-Step "端口 $first 被占用，改用 $Port。"
    }
    $url = "http://${Address}:$Port/"

    if (-not (Test-Path -LiteralPath $Info.logDir)) { New-Item -ItemType Directory -Force -Path $Info.logDir | Out-Null }
    $viteArgs = @($Info.viteJs)
    if ($Mode -eq 'preview') { $viteArgs += 'preview' }
    $viteArgs += @('--host', $Address, '--port', "$Port", '--strictPort')
    $quoted = foreach ($arg in $viteArgs) { if ($arg -match '\s') { '"' + $arg + '"' } else { $arg } }

    $proc = Start-Process -FilePath $node -ArgumentList ($quoted -join ' ') `
        -WorkingDirectory $Info.dir -WindowStyle Hidden `
        -RedirectStandardOutput $Info.outLog -RedirectStandardError $Info.errLog -PassThru

    Write-Step "$($Info.name)：启动中（$Mode，PID $($proc.Id)）…"
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $ready = $false
    while ((Get-Date) -lt $deadline) {
        if ($proc.HasExited) { break }
        if ((Test-PortOpen $Address $Port 500) -and (Test-HttpOk $url)) { $ready = $true; break }
        Start-Sleep -Milliseconds 400
    }
    if (-not $ready) {
        if (-not $proc.HasExited) { & taskkill.exe /F /T /PID $proc.Id 2>&1 | Out-Null }
        throw "服务没能在 $TimeoutSec 秒内起来。错误日志末尾：`n$(Get-LogTail $Info.errLog)"
    }

    Save-ServiceState $Info ([pscustomobject]@{
            pid = $proc.Id; project = $Info.name; mode = $Mode; port = $Port
            address = $Address; url = $url; node = $node; startedAt = (Get-Date).ToString('s')
        })

    Write-Step "已就绪：$url"
    Write-Step "日志：$($Info.outLog)"
    if ($Open) { Start-Process $url }
}

function Show-ServiceStatus($Info) {
    $state = Read-ServiceState $Info
    $proc = Get-ServiceProcess $Info
    if (-not $proc) {
        if ($state) { Clear-ServiceState $Info }
        Write-Step "$($Info.name)：未运行。"
        return
    }
    $health = if (Test-HttpOk $state.url) { 'HTTP 正常' } else { '端口在监听，但 HTTP 没响应' }
    Write-Step "$($Info.name)：运行中 PID $($proc.Id)，模式 $($state.mode)，$health"
    Write-Step "地址：$($state.url)（启动于 $($state.startedAt)）"
}

function Show-ServiceLogs($Info) {
    foreach ($file in @($Info.outLog, $Info.errLog)) {
        if (-not (Test-Path -LiteralPath $file)) { continue }
        Write-Host "--- $file ---"
        $tail = Get-LogTail $file 30
        if ($tail) { Write-Host $tail } else { Write-Host '(空)' }
    }
}

if (-not $Project) { Show-ProjectList; return }

$info = Resolve-Project $Project
switch ($Action) {
    'start' { Start-ProjectService $info }
    'stop' { Stop-ProjectService $info }
    'restart' { Stop-ProjectService $info; Start-Sleep -Milliseconds 800; Start-ProjectService $info }
    'status' { Show-ServiceStatus $info }
    'logs' { Show-ServiceLogs $info }
}
