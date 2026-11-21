# Start/stop the Flurry Town client (Vite on http://localhost:5173) in the background, as one process tree.
#   powershell -ExecutionPolicy Bypass -File client/dev.ps1 start   |   ... stop
param([ValidateSet('start', 'stop', 'restart')][string]$cmd = 'start')
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$pidFile = Join-Path $here '.dev.pid'
$log = Join-Path $here '.dev.log'
if ($cmd -in 'stop', 'restart') {
  if (Test-Path $pidFile) {
    & taskkill.exe /T /F /PID (Get-Content $pidFile) 2>$null | Out-Null
    Remove-Item $pidFile -Force -Confirm:$false
  }
  'stopped'
}
if ($cmd -in 'start', 'restart') {
  $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npx vite --port 5173 --strictPort' -WorkingDirectory $here -RedirectStandardOutput $log -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
  $p.Id | Set-Content $pidFile
  "started (pid $($p.Id)): http://localhost:5173"
}
