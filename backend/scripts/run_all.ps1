# Chạy toàn bộ hệ thống (7 service backend + web Vite), mỗi service một cửa sổ PowerShell riêng.
#   .\scripts\run_all.ps1              # khởi động, chờ sẵn sàng, mở trình duyệt
#   .\scripts\run_all.ps1 -Watch       # như trên rồi canh gác: service nào chết thì tự chạy lại
#   .\scripts\run_all.ps1 -DongGoi     # web bản đóng gói: mở nhanh, nhẹ (nên dùng khi demo); sửa code
#                                      # web thì chạy lại lệnh để đóng gói lại
#   .\scripts\run_all.ps1 -Stop        # tắt tất cả service (cả web) và cửa sổ của chúng
# Tuỳ chọn: -NoWeb (không chạy web), -NoBrowser (không mở trình duyệt), -Interval 10 (giây giữa
# hai lần kiểm tra khi -Watch). Service đang chạy sẵn (cổng đã trả lời) thì không mở thêm.
# Nhật ký canh gác: logs\watchdog.log ở thư mục gốc dự án (bổ sung 09/12/2026).
param(
    [switch]$Stop,
    [switch]$Watch,
    [switch]$DongGoi,
    [switch]$NoWeb,
    [switch]$NoBrowser,
    [ValidateRange(3, 300)][int]$Interval = 10
)

$ErrorActionPreference = "Stop"
$Backend = Split-Path -Parent $PSScriptRoot
$Root = Split-Path -Parent $Backend
$WebDir = Join-Path $Root "web"
$Python = Join-Path $Backend ".venv\Scripts\python.exe"
$LogDir = Join-Path $Root "logs"
$LogFile = Join-Path $LogDir "watchdog.log"
$WebUrl = "http://localhost:5173/"
# Dấu nhận biết cửa sổ do script này mở (dùng khi -Stop đóng cửa sổ).
$Marker = "tlhv"
$WebCommand = "npm run dev"

# Thứ tự: qlsv_api trước (MCP server gọi vào nó), assistant_api, web sau cùng.
# Grace = số giây sau khi khởi động chưa coi là "chết" (quy_che nạp mô hình lâu hơn).
$Services = @(
    @{ Name = "qlsv_api";      Module = "src.qlsv_api.main";        File = "src\qlsv_api\main.py";        Port = 8001; Grace = 60 },
    @{ Name = "mcp dao_tao";   Module = "src.mcp_servers.dao_tao";   File = "src\mcp_servers\dao_tao.py";   Port = 9101; Grace = 60 },
    @{ Name = "mcp ctsv";      Module = "src.mcp_servers.ctsv";      File = "src\mcp_servers\ctsv.py";      Port = 9102; Grace = 60 },
    @{ Name = "mcp tai_chinh"; Module = "src.mcp_servers.tai_chinh"; File = "src\mcp_servers\tai_chinh.py"; Port = 9103; Grace = 60 },
    @{ Name = "mcp quy_che";   Module = "src.mcp_servers.quy_che";   File = "src\mcp_servers\quy_che.py";   Port = 9104; Grace = 180 },
    @{ Name = "mcp thu_vien";  Module = "src.mcp_servers.thu_vien";  File = "src\mcp_servers\thu_vien.py";  Port = 9105; Grace = 60 },
    @{ Name = "assistant_api"; Module = "src.assistant_api.main";    File = "src\assistant_api\main.py";    Port = 8000; Grace = 90 }
)
if (-not $NoWeb) {
    $Services += @{ Name = "web"; Module = $null; File = $null; Port = 5173; Grace = 60; Web = $true }
}

# ---------------------------------------------------------------------------------------------
function Write-Log([string]$Message, [string]$Color = "Gray") {
    $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
    Write-Host $line -ForegroundColor $Color
    if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir | Out-Null }
    Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

function Test-ServicePort([hashtable]$s) {
    # Web (Vite) nghe "localhost" (có thể là ::1), backend nghe 127.0.0.1.
    $hostName = if ($s.Web) { "localhost" } else { "127.0.0.1" }
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $task = $client.ConnectAsync($hostName, $s.Port)
        return ($task.Wait(1500) -and $client.Connected)
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

function Get-ServiceProcesses([hashtable]$s) {
    if ($s.Web) {
        $pattern = [regex]::Escape($WebDir) + ".*vite"
        return @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
            Where-Object { $_.CommandLine -match $pattern })
    }
    $pattern = "-m " + [regex]::Escape($s.Module) + "(\s|`"|$)"
    return @(Get-CimInstance Win32_Process -Filter "Name like 'python%'" |
        Where-Object { $_.CommandLine -match $pattern })
}

function Stop-TlhvService([hashtable]$s) {
    foreach ($p in (Get-ServiceProcesses $s)) {
        Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

# Dùng PowerShell 7 nếu có, không thì Windows PowerShell 5.1.
$Shell = if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" }

function Start-TlhvService([hashtable]$s) {
    $title = "$Marker | $($s.Name) :$($s.Port)"
    if ($s.Web) {
        $command = "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$WebDir'; $WebCommand"
    } else {
        $command = "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$Backend'; & '$Python' -m $($s.Module)"
    }
    Start-Process $Shell -ArgumentList "-NoExit", "-NoProfile", "-Command", $command | Out-Null
    $s.StartedAt = Get-Date
}

function Test-Available([hashtable]$s) {
    if ($s.Web) {
        if (-not (Test-Path (Join-Path $WebDir "node_modules"))) {
            Write-Host ("  - {0,-14} bỏ qua (chưa chạy 'npm install' trong web\)" -f $s.Name) -ForegroundColor DarkGray
            return $false
        }
        return $true
    }
    if (-not (Test-Path (Join-Path $Backend $s.File))) {
        Write-Host ("  - {0,-14} bỏ qua (chưa có {1})" -f $s.Name, $s.File) -ForegroundColor DarkGray
        return $false
    }
    return $true
}

function Get-Health {
    try {
        return Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 3
    } catch {
        return $null
    }
}

# ---------------------------------------------------------------------------------------------
if ($Stop) {
    $count = 0
    foreach ($s in $Services) {
        $procs = Get-ServiceProcesses $s
        $count += $procs.Count
        Stop-TlhvService $s
    }
    # Đóng các cửa sổ PowerShell đã mở service (cả cửa sổ của bản script cũ, không có dấu tlhv).
    $modules = ($Services | Where-Object { $_.Module } | ForEach-Object { [regex]::Escape($_.Module) }) -join "|"
    $windows = Get-CimInstance Win32_Process -Filter "Name='pwsh.exe' or Name='powershell.exe'" |
        Where-Object {
            $_.CommandLine -match "-NoExit" -and (
                $_.CommandLine -match "WindowTitle = '$Marker \|" -or
                $_.CommandLine -match "-m ($modules)" -or
                $_.CommandLine -match "WindowTitle = 'web :5173")
        }
    foreach ($w in $windows) { Stop-Process -Id $w.ProcessId -Force -ErrorAction SilentlyContinue }
    Write-Host "Đã tắt $count tiến trình service, đóng $(@($windows).Count) cửa sổ." -ForegroundColor Yellow
    return
}

if (-not (Test-Path $Python)) {
    Write-Error "Chưa có môi trường ảo: $Python. Chạy: python -m venv .venv; pip install -e "".[dev]"""
}
if (-not (Test-Path (Join-Path $Root ".env"))) {
    Write-Warning "Chưa có file .env ở thư mục gốc dự án (sao chép từ .env.example)."
}

# Đóng gói web TRƯỚC khi mở service. Đóng gói vào thư mục tạm rồi mới thay web\dist: đóng gói lỗi thì
# bản cũ còn nguyên và quay về bản lập trình, không làm hỏng buổi demo.
if ($DongGoi -and -not $NoWeb -and (Test-Path (Join-Path $WebDir "node_modules"))) {
    Write-Host "Đang đóng gói web..." -NoNewline
    Push-Location $WebDir
    try {
        $log = & npm run build -- --outDir dist-moi --emptyOutDir 2>&1
        $built = ($LASTEXITCODE -eq 0) -and (Test-Path "dist-moi\index.html")
        if ($built) {
            # Chép chứ không đổi tên thư mục: Vite đang chạy giữ thư mục nên Windows từ chối đổi tên.
            # index.html chép sau cùng, khi mọi tệp nó cần đã có; rồi mới dọn tệp của bản cũ.
            New-Item -ItemType Directory -Force "dist" | Out-Null
            Get-ChildItem "dist-moi" -Exclude "index.html" | Copy-Item -Destination "dist" -Recurse -Force
            Copy-Item "dist-moi\index.html" "dist\index.html" -Force
            $keep = @(Get-ChildItem "dist-moi\assets" -File | ForEach-Object { $_.Name })
            Get-ChildItem "dist\assets" -File | Where-Object { $_.Name -notin $keep } |
                Remove-Item -Force -ErrorAction SilentlyContinue
            Remove-Item "dist-moi" -Recurse -Force -ErrorAction SilentlyContinue
        }
    } finally {
        Pop-Location
    }
    if ($built) {
        Write-Host " xong." -ForegroundColor Green
        $WebCommand = "npm run preview"
        $web = $Services | Where-Object { $_.Web }
        # Cổng 5173 đang là bản lập trình thì tắt để thay; đang là bản đóng gói thì tự nhận tệp mới
        if ((Test-ServicePort $web) -and -not (Get-ServiceProcesses $web | Where-Object { $_.CommandLine -match "preview" })) {
            Stop-TlhvService $web
            Start-Sleep -Seconds 1
        }
    } else {
        Write-Host " LỖI, dùng bản lập trình thay thế. Chi tiết:" -ForegroundColor Yellow
        $log | Select-Object -Last 15 | ForEach-Object { Write-Host "    $_" }
    }
}

$Active = @()
foreach ($s in $Services) {
    if (-not (Test-Available $s)) { continue }
    $Active += $s
    if (Test-ServicePort $s) {
        $s.StartedAt = Get-Date
        Write-Host ("  = {0,-14} đang chạy sẵn (cổng {1}), không mở thêm" -f $s.Name, $s.Port) -ForegroundColor Cyan
        continue
    }
    Start-TlhvService $s
    Write-Host ("  + {0,-14} khởi động, cổng {1}" -f $s.Name, $s.Port) -ForegroundColor Green
    if ($s.Name -eq "qlsv_api") { Start-Sleep -Seconds 2 }
}

# Chờ mọi cổng trả lời và assistant_api báo /health (tối đa 3 phút).
Write-Host ""
Write-Host "Đang chờ các service sẵn sàng..." -NoNewline
$deadline = (Get-Date).AddMinutes(3)
do {
    $down = @($Active | Where-Object { -not (Test-ServicePort $_) })
    $health = if ($down.Count -eq 0) { Get-Health } else { $null }
    if ($down.Count -eq 0 -and $health) { break }
    Write-Host "." -NoNewline
    Start-Sleep -Seconds 2
} while ((Get-Date) -lt $deadline)
Write-Host ""

foreach ($s in $Active) {
    $ok = Test-ServicePort $s
    $state = if ($ok) { "sẵn sàng" } else { "CHƯA TRẢ LỜI (xem cửa sổ '$Marker | $($s.Name)')" }
    $color = if ($ok) { "Green" } else { "Red" }
    Write-Host ("  {0,-14} :{1,-5} {2}" -f $s.Name, $s.Port, $state) -ForegroundColor $color
}
if ($health) {
    $mcp = ($health.mcp_server.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ", "
    Write-Host "  /health: $($health.trang_thai); MCP: $mcp" -ForegroundColor Green
} else {
    Write-Host "  /health: assistant_api chưa trả lời." -ForegroundColor Red
}

Write-Host ""
Write-Host "MCP endpoint: http://127.0.0.1:<cổng>/mcp (OAuth: token JWT do assistant_api cấp; MCP_AUTH_MODE=token -> Bearer <INTERNAL_API_TOKEN>)"
$webActive = @($Active | Where-Object { $_.Web }).Count -gt 0
if ($webActive) {
    Write-Host "Giao diện: $WebUrl" -ForegroundColor Green
    if (-not $NoBrowser) { Start-Process $WebUrl }
}
Write-Host "Tắt tất cả: .\scripts\run_all.ps1 -Stop"

if (-not $Watch) { return }

# ---------------------------------------------------------------------------------------------
# Canh gác: mỗi $Interval giây kiểm tra cổng. Một service bị coi là chết khi đã qua thời gian
# khởi động (Grace) và 2 lần kiểm tra liên tiếp không trả lời -> tắt tiến trình còn sót (có thể
# đang treo) rồi chạy lại. Mọi sự kiện ghi vào logs\watchdog.log.
$Host.UI.RawUI.WindowTitle = "$Marker | canh gác (Ctrl+C để dừng)"
Write-Host ""
Write-Log "Bắt đầu canh gác $($Active.Count) service, kiểm tra mỗi $Interval giây (Ctrl+C để dừng)." "Cyan"
foreach ($s in $Active) { $s.Fails = 0; $s.Down = $false; $s.Restarts = 0 }

while ($true) {
    Start-Sleep -Seconds $Interval
    foreach ($s in $Active) {
        if (Test-ServicePort $s) {
            if ($s.Down) {
                Write-Log ("{0} đã trả lời trở lại (cổng {1})." -f $s.Name, $s.Port) "Green"
            }
            $s.Fails = 0
            $s.Down = $false
            continue
        }
        if (((Get-Date) - $s.StartedAt).TotalSeconds -lt $s.Grace) { continue }  # đang khởi động
        $s.Fails++
        if ($s.Fails -lt 2) { continue }
        $alive = (Get-ServiceProcesses $s).Count
        $reason = if ($alive -gt 0) { "tiến trình còn nhưng không trả lời (treo)" } else { "tiến trình đã tắt" }
        Write-Log ("{0} (cổng {1}) không trả lời: {2} -> chạy lại." -f $s.Name, $s.Port, $reason) "Yellow"
        Stop-TlhvService $s
        Start-Sleep -Seconds 1
        Start-TlhvService $s
        $s.Restarts++
        $s.Fails = 0
        $s.Down = $true
    }
}
