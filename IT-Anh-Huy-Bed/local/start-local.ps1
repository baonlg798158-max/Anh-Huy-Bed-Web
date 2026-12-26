# Ánh Huy Bed - chạy xem trước trên laptop Windows.
# Cần: Java 21 (JDK/JRE), Node.js 20+, PostgreSQL đang chạy (localhost:5432, db anhhuy_bed).
# shortcut: chạy 3 tiến trình trong 3 cửa sổ; khi lên VPS dùng docker-compose.prod.yml + Vercel (docs/deploy/DEPLOY.md).
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Local = $PSScriptRoot
Set-Location $Root

function Need($cmd, $hint) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Write-Host "THIẾU $cmd. $hint" -ForegroundColor Red
    Read-Host "Nhấn Enter để thoát"; exit 1
  }
}

# --- Java: ưu tiên JDK 21 trong thư mục .jdks của IntelliJ nếu PATH chưa có ---
$java = "java"
$jv = (& cmd /c "java -version 2>&1") -join " "
if ($LASTEXITCODE -ne 0 -or $jv -notmatch '"(2[1-9]|[3-9]\d)') {
  $cand = Get-ChildItem "$env:USERPROFILE\.jdks" -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match '(^|-)(2[1-9]|[3-9]\d)' } | Select-Object -First 1
  if ($cand) { $java = Join-Path $cand.FullName "bin\java.exe" }
  else { Write-Host "Cần Java 21 trở lên: https://adoptium.net (Temurin 21)" -ForegroundColor Red; Read-Host "Enter để thoát"; exit 1 }
}
Need "npm" "Cài Node.js 20 LTS hoặc mới hơn: https://nodejs.org"

# --- Cấu hình local (đọc local\local.env nếu có) ---
$envFile = Join-Path $Local "local.env"
if (-not (Test-Path $envFile)) { Copy-Item (Join-Path $Local "local.env.example") $envFile }
Get-Content $envFile | Where-Object { $_ -match '^\s*[A-Z_]+=' } | ForEach-Object {
  $k, $v = $_ -split '=', 2; [Environment]::SetEnvironmentVariable($k.Trim(), $v.Trim(), "Process")
}
$env:MEDIA_LOCAL_DIR = Join-Path $Local "media"
New-Item -ItemType Directory -Force $env:MEDIA_LOCAL_DIR | Out-Null

# --- Mở cho điện thoại / máy khác cùng Wi-Fi: dùng IP LAN của laptop ---
$lanIp = Get-NetIPConfiguration -ErrorAction SilentlyContinue |
  Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } |
  ForEach-Object { $_.IPv4Address } | Select-Object -First 1 -ExpandProperty IPAddress
# Trình duyệt gọi API và ảnh qua chính cổng 3000/3001 ("/api/v1", "/media"), Next chuyển tới backend:
# IP đổi cũng không cần build lại. Phía máy chủ Next gọi thẳng backend qua localhost.
$apiUrl = "/api/v1"
$env:API_INTERNAL_URL = "http://localhost:8080/api/v1"
$env:LOCAL_BACKEND_URL = "http://localhost:8080"
$origins = @(($env:CORS_ALLOWED_ORIGINS -split ",") | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$origins += "http://localhost:3000", "http://localhost:3001"
if ($lanIp) { $origins += "http://${lanIp}:3000", "http://${lanIp}:3001" }
$env:CORS_ALLOWED_ORIGINS = ($origins | Select-Object -Unique) -join ","

# --- Backend ---
$jar = Join-Path $Local "anh-huy-bed-backend.jar"
# Bản cập nhật được chép vào dưới tên .jar.new (file .jar bị khóa khi backend đang chạy): thay vào trước khi chạy.
if (Test-Path "$jar.new") { Move-Item -Force "$jar.new" $jar; Write-Host "Đã cập nhật backend mới." -ForegroundColor Green }
if (-not (Test-Path $jar)) {
  Write-Host "Không thấy $jar. Đang build bằng Maven..." -ForegroundColor Yellow
  Need "mvn" "Hoặc chép file anh-huy-bed-backend.jar vào thư mục local."
  Push-Location backend; mvn -B -q -DskipTests package; Pop-Location
  Copy-Item (Get-ChildItem backend\target\*.jar | Select-Object -First 1).FullName $jar
}
Start-Process -FilePath $java -ArgumentList "-jar", "`"$jar`"" -WorkingDirectory $Local `
  -RedirectStandardOutput (Join-Path $Local "backend.log") -RedirectStandardError (Join-Path $Local "backend-error.log") -WindowStyle Hidden
Write-Host "Backend đang khởi động (log: local\backend.log)..."

# --- Admin + Website: cài và build lần đầu, sau đó chỉ chạy ---
foreach ($app in @(@{dir="admin"; port=3001}, @{dir="storefront"; port=3000})) {
  Push-Location $app.dir
  # NEXT_PUBLIC_API_URL được gắn cứng lúc build: đổi giá trị này thì build lại.
  $env:NEXT_PUBLIC_API_URL = $apiUrl
  if (-not (Test-Path "node_modules")) { Write-Host "Cài thư viện $($app.dir) (lần đầu, vài phút)..."; npm ci --no-audit --no-fund }
  $stamp = Join-Path ".next" "BUILD_ID"
  $apiStamp = Join-Path ".next" "LOCAL_API_URL.txt"
  $newest = (Get-ChildItem src, next.config.ts -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime
  $builtFor = if (Test-Path $apiStamp) { (Get-Content $apiStamp -Raw).Trim() } else { "" }
  if (-not (Test-Path $stamp) -or (Get-Item $stamp).LastWriteTime -lt $newest -or $builtFor -ne $apiUrl) {
    Write-Host "Build $($app.dir) (API: $apiUrl)..."; npm run build
    if ($LASTEXITCODE -eq 0) { Set-Content -Path $apiStamp -Value $apiUrl -Encoding ascii }
  }
  $log = Join-Path $Local "$($app.dir).log"
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "npx next start -p $($app.port) > `"$log`" 2>&1" -WorkingDirectory (Get-Location).Path -WindowStyle Hidden
  Pop-Location
}

# --- Chờ backend sẵn sàng rồi mở trình duyệt ---
for ($i = 0; $i -lt 90; $i++) {
  try { Invoke-WebRequest "http://localhost:8080/actuator/health" -UseBasicParsing -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep 2 }
}
Start-Process "http://localhost:3001"
Start-Process "http://localhost:3000"

# --- Lối tắt trên Desktop (tạo 1 lần) ---
$desk = [Environment]::GetFolderPath("Desktop")
$ws = New-Object -ComObject WScript.Shell
foreach ($s in @(@{n="Ánh Huy Bed - Chạy"; t=(Join-Path $Local "start-local.bat")}, @{n="Ánh Huy Bed - Dừng"; t=(Join-Path $Local "stop-local.bat")})) {
  $lnk = Join-Path $desk "$($s.n).lnk"
  if (-not (Test-Path -LiteralPath $lnk)) {
    # WScript.Shell không lưu được tên có dấu: lưu tên tạm ASCII rồi đổi tên.
    try {
      $tmp = Join-Path $desk ("anhhuybed-" + [guid]::NewGuid().ToString("N") + ".lnk")
      $sc = $ws.CreateShortcut($tmp); $sc.TargetPath = $s.t; $sc.WorkingDirectory = $Local; $sc.Save()
      Move-Item -LiteralPath $tmp -Destination $lnk
    } catch { Write-Host "Không tạo được lối tắt $($s.n): $_" -ForegroundColor Yellow }
  }
}
Write-Host ""
Write-Host "Đã chạy:" -ForegroundColor Green
Write-Host "  Website : http://localhost:3000"
Write-Host "  Admin   : http://localhost:3001  (email: $env:BOOTSTRAP_ADMIN_EMAIL)"
Write-Host "  API     : http://localhost:8080/api/v1"
if ($lanIp) {
  Write-Host ""
  Write-Host "Máy khác / điện thoại cùng Wi-Fi mở:" -ForegroundColor Green
  Write-Host "  Website : http://${lanIp}:3000"
  Write-Host "  Admin   : http://${lanIp}:3001"
}
Write-Host "Dừng: chạy local\stop-local.bat hoặc lối tắt 'Ánh Huy Bed - Dừng' trên Desktop."
Read-Host "Nhấn Enter để đóng cửa sổ này (ứng dụng vẫn chạy)"
