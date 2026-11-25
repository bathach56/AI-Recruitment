$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
Push-Location $repoRoot
try {
    dotnet build tools/FunctionalFixtures/FunctionalFixtures.csproj -p:UseAppHost=false
    if ($LASTEXITCODE -ne 0) { throw 'Build công cụ dữ liệu mẫu thất bại.' }
    dotnet tools/FunctionalFixtures/bin/Debug/net10.0/FunctionalFixtures.dll --seed $repoRoot
    if ($LASTEXITCODE -ne 0) { throw 'Chưa tạo được dữ liệu. Kiểm tra SQL LocalDB; không chạy công cụ reset dữ liệu cũ.' }
    Write-Host 'Hướng dẫn: docs/TEST_CHUC_NANG_QA.md'
    Write-Host 'Tài khoản: webAI/App_Data/functional-fixtures-v1/accounts.json'
    Write-Host 'ID dữ liệu: webAI/App_Data/functional-fixtures-v1/manifest.json'
} finally { Pop-Location }
