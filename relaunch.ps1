# Run as a separate Windows process so the desktop can stop its Host over IPC.
$ErrorActionPreference = 'Stop'
$target = ConvertFrom-Json -InputObject $env:DSH_RESTART_TARGET
$env:DSH_RESTART_TARGET = $null
$desktop = [Diagnostics.Process]::GetProcessById($target.shell)
$backend = [Diagnostics.Process]::GetProcessById($target.host)
# Pin the process handles before checking the relationship to avoid PID reuse.
$null = $desktop.Handle
$null = $backend.Handle
if ($desktop.Path -ne $target.exe -or $backend.Path -ne $desktop.Path) { exit 2 }
if ($desktop.StartTime -gt $backend.StartTime) { exit 3 }
$child = Get-CimInstance Win32_Process -Filter "ProcessId = $($backend.Id)"
if ($child.ParentProcessId -ne $desktop.Id) { exit 4 }
$lock = Join-Path $target.profile 'package.json.lock'
$program = [Diagnostics.ProcessStartInfo]::new()
$program.FileName = $desktop.Path
$program.WorkingDirectory = Split-Path -LiteralPath $desktop.Path
$program.UseShellExecute = $false
[Console]::WriteLine('ready')
if ([Console]::ReadLine() -ne 'go') { exit 5 }
Start-Sleep -Milliseconds 300
if ($backend.HasExited -or $desktop.HasExited -or (Test-Path -LiteralPath $lock)) { exit 6 }
$desktop.Kill()
if (-not $desktop.WaitForExit(8000)) { exit 7 }
if (-not $backend.WaitForExit(20000)) { exit 8 }
$null = [Diagnostics.Process]::Start($program)
