$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$logRoot = Join-Path $repoRoot '.local-run'
New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
$logPath = Join-Path $logRoot ('upload-diagnostic-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.log')
Push-Location $repoRoot
try {
    dotnet build webAI/webAI.csproj --no-restore -p:UseAppHost=false
    if ($LASTEXITCODE -ne 0) { throw 'Build failed. Stop the running web/debug session and retry.' }
    Write-Host 'Open https://localhost:7239/Candidate?tab=resumes and upload once. Keep this terminal open.'
    Write-Host "Log: $logPath"
    $ErrorActionPreference = 'Continue'
    dotnet run --project webAI/webAI.csproj --no-build --no-launch-profile -- --urls 'https://localhost:7239;http://localhost:5131' --environment Development --Logging:LogLevel:Microsoft.AspNetCore=Information 2>&1 | Tee-Object -FilePath $logPath
    $webExitCode = $LASTEXITCODE
    "Web process exit code: $webExitCode" | Tee-Object -FilePath $logPath -Append
} finally { Pop-Location }
