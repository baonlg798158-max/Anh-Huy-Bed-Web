# Dừng backend (cổng 8080), admin (3001), website (3000).
foreach ($port in 8080, 3001, 3000) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
}
Write-Host "Đã dừng Ánh Huy Bed." -ForegroundColor Green
Start-Sleep 2
