<#
.SYNOPSIS
  Sobe a API (perfil https) e o site web (ng serve com proxy) para desenvolvimento.

.DESCRIPTION
  1. Se a API já responde em https://localhost:7154, usa a que está no ar.
  2. Se há uma Scheduling.Api rodando sem a porta 7154 (ex.: perfil http), avisa e para;
     com -Restart, encerra essa instância e sobe a do perfil https.
  3. Senão, sobe a API em segundo plano (log em %TEMP%\schedulemanager-api.log) e espera ficar pronta.
  4. Roda `npm start` no terminal atual. Ao sair (Ctrl+C), encerra a API que este script iniciou.

.EXAMPLE
  npm run dev
  powershell -ExecutionPolicy Bypass -File scripts/dev.ps1 -Restart
#>
param(
  [string]$ApiDir = (Join-Path $PSScriptRoot '..\..\api\src'),
  [int]$ApiPort = 7154,
  [int]$TimeoutSeconds = 120,
  [switch]$Restart
)

$ErrorActionPreference = 'Stop'
$webDir = Resolve-Path (Join-Path $PSScriptRoot '..')
$logFile = Join-Path $env:TEMP 'schedulemanager-api.log'

function Test-Port([int]$Port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect('localhost', $Port, $null, $null)
    return $async.AsyncWaitHandle.WaitOne(500) -and $client.Connected
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Stop-Tree([int]$ProcessId) {
  # O processo pode já ter terminado: ignore o erro do taskkill nesse caso.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'SilentlyContinue'
  & taskkill.exe /PID $ProcessId /T /F *> $null
  $ErrorActionPreference = $previous
}

$apiProcess = $null

if (Test-Port $ApiPort) {
  Write-Host "API já está no ar em https://localhost:$ApiPort — usando a instância existente." -ForegroundColor Green
} else {
  $other = Get-Process -Name 'Scheduling.Api' -ErrorAction SilentlyContinue
  if ($other) {
    if (-not $Restart) {
      Write-Host "Há uma Scheduling.Api rodando (pid $($other.Id -join ', ')) sem a porta $ApiPort (provavelmente o perfil http)." -ForegroundColor Yellow
      Write-Host "O proxy do site aponta para https://localhost:$ApiPort. Rode de novo com -Restart para encerrá-la e subir o perfil https." -ForegroundColor Yellow
      exit 1
    }
    Write-Host "Encerrando a Scheduling.Api existente (pid $($other.Id -join ', '))..."
    $other | ForEach-Object { Stop-Tree $_.Id }
    Start-Sleep -Seconds 2
  }

  if (-not (Test-Path (Join-Path $ApiDir 'Scheduling.Api'))) {
    throw "Pasta da API não encontrada: $ApiDir (use -ApiDir)."
  }

  Write-Host "Subindo a API (perfil https). Log: $logFile"
  $apiProcess = Start-Process -FilePath 'dotnet' `
    -ArgumentList 'run', '--project', 'Scheduling.Api', '--launch-profile', 'https' `
    -WorkingDirectory (Resolve-Path $ApiDir) `
    -RedirectStandardOutput $logFile -RedirectStandardError "$logFile.err" `
    -WindowStyle Hidden -PassThru
  # Guarda o handle já: sem isso, o ExitCode de um processo encerrado volta vazio.
  $null = $apiProcess.Handle

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while (-not (Test-Port $ApiPort)) {
    if ($apiProcess.HasExited) {
      Write-Host "A API terminou ao iniciar (código $($apiProcess.ExitCode)). Últimas linhas do log:" -ForegroundColor Red
      Get-Content $logFile, "$logFile.err" -Tail 20 -Encoding UTF8 -ErrorAction SilentlyContinue
      exit 1
    }
    if ((Get-Date) -gt $deadline) {
      Stop-Tree $apiProcess.Id
      throw "A API não respondeu em $TimeoutSeconds s. Veja $logFile."
    }
    Start-Sleep -Seconds 2
  }
  Write-Host "API pronta em https://localhost:$ApiPort (Swagger: /swagger)." -ForegroundColor Green
}

try {
  Write-Host 'Subindo o site em http://localhost:4200 (Ctrl+C para sair)...'
  Push-Location $webDir
  & npm.cmd start
} finally {
  Pop-Location
  if ($apiProcess -and -not $apiProcess.HasExited) {
    Write-Host 'Encerrando a API iniciada por este script...'
    Stop-Tree $apiProcess.Id
  }
}
