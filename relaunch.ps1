# The supervisor launches the new desktop only after a successful exit.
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
# Closing the title-bar window only hides DSH in the system tray.
# Invoke the native Application > Exit item, scoped to the validated desktop.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$ui = [Windows.Automation.AutomationElement]
$scope = [Windows.Automation.TreeScope]
$type = [Windows.Automation.ControlType]
$processFilter = [Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty, $desktop.Id)
$menuFilter = [Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty, $type::Menu)
$itemFilter = [Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty, $type::MenuItem)
$exitNames = @('Exit', '退出', '終了', 'Salir', 'Quitter', 'Beenden', 'Выход', 'Sair')
function Find-ExitItem {
  foreach ($window in $ui::RootElement.FindAll($scope::Children, $processFilter)) {
    foreach ($menu in $window.FindAll($scope::Descendants, $menuFilter)) {
      $items = $menu.FindAll($scope::Children, $itemFilter)
      if ($items.Count -lt 4 -or $items[0].Current.Name -notmatch 'DeepSeek Harness') { continue }
      $last = $items[$items.Count - 1]
      if ($last.Current.ProcessId -eq $desktop.Id -and $last.Current.IsEnabled -and
          -not $last.Current.IsOffscreen -and $last.Current.Name -in $exitNames) { return $last }
    }
  }
}
[Console]::WriteLine('ready')
if ([Console]::ReadLine() -ne 'go') { exit 5 }
$clock = [Diagnostics.Stopwatch]::StartNew()
do {
  Start-Sleep -Milliseconds 100
  $item = Find-ExitItem
} until ($item -or $clock.ElapsedMilliseconds -gt 4500)
if (-not $item -or $clock.ElapsedMilliseconds -gt 6000) { exit 9 }
if ($backend.HasExited -or $desktop.HasExited -or (Test-Path -LiteralPath $lock)) { exit 6 }
$action = $item.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern)
$action.Invoke()
# Never force quit, including when DSH asks for confirmation or the user cancels.
if (-not $desktop.WaitForExit(35000)) { exit 7 }
if (-not $backend.WaitForExit(20000)) { exit 8 }
exit 0
