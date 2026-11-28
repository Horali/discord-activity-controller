# Start the live controller OUTSIDE the Claude desktop app's package.
#
# The Claude desktop app is an MSIX package. Programs it starts get a private
# copy of HKCU\Software and of AppData. If the live app starts from a Claude
# session, its login entry and its data go into that private copy, and Windows
# never sees them. WMI (Win32_Process.Create) starts the process from a system
# service, so it gets the real registry and the real AppData.
#
# Usage: powershell -ExecutionPolicy Bypass -File tools\start-live.ps1

$repo = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $repo 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $exe)) { throw "Electron not found: $exe (run: node node_modules/electron/install.js)" }

$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
  CommandLine      = "`"$exe`" `"$repo`" --hidden"
  CurrentDirectory = $repo
}
if ($r.ReturnValue -ne 0) { throw "Start failed, code $($r.ReturnValue)" }
"Started the controller, PID $($r.ProcessId). A second copy only opens the window of the first."
