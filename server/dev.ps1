# Start/stop the local Flurry Town server (wrangler dev) as one process tree, so stopping never leaves
# orphaned workerd runtimes holding port 8787.
#   powershell -File server/dev.ps1 start   |   powershell -File server/dev.ps1 stop
param([ValidateSet('start', 'stop', 'restart')][string]$cmd = 'start')
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$pidFile = Join-Path $here '.dev.pid'
$log = Join-Path $here '.dev.log'

function Stop-Dev {
  if (Test-Path $pidFile) {
    $id = Get-Content $pidFile
    & taskkill.exe /T /F /PID $id 2>$null | Out-Null
    Remove-Item $pidFile -Force -Confirm:$false
  }
  Get-Process -Name workerd -ErrorAction SilentlyContinue | Stop-Process -Force -Confirm:$false
}

if ($cmd -in 'stop', 'restart') { Stop-Dev; 'stopped' }
if ($cmd -in 'start', 'restart') {
  $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npx wrangler dev --port 8787 --ip 127.0.0.1 --show-interactive-dev-session=false' -WorkingDirectory $here -RedirectStandardOutput $log -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
  $p.Id | Set-Content $pidFile
  "started (pid $($p.Id)), log: $log"
}
