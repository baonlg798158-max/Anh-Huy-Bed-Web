# Chạy MỘT LẦN bằng quyền Administrator (chuột phải > Run with PowerShell as administrator,
# hoặc: Start-Process powershell -Verb RunAs -ArgumentList '-ExecutionPolicy Bypass -File "<đường dẫn file này>"').
# 1) Đặt mạng Wi-Fi đang dùng là Private (mạng nhà/tin cậy).
# 2) Mở cổng 3000 (website), 3001 (admin), 8080 (API) cho mạng Private.
$ErrorActionPreference = "Stop"
Get-NetConnectionProfile | Where-Object { $_.InterfaceAlias -like "Wi-Fi*" } | ForEach-Object {
  Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private
  Write-Host "Mạng '$($_.Name)' đã chuyển sang Private." -ForegroundColor Green
}
foreach ($p in @(@{port=3000; n="Website"}, @{port=3001; n="Admin"}, @{port=8080; n="API"})) {
  $name = "Anh Huy Bed $($p.n) ($($p.port))"
  if (-not (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $name -Direction Inbound -Protocol TCP -LocalPort $p.port -Action Allow -Profile Private | Out-Null
  }
  Write-Host "Đã mở cổng $($p.port) ($($p.n)) cho mạng Private." -ForegroundColor Green
}
Read-Host "Xong. Nhấn Enter để đóng"
