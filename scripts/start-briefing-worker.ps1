param(
  [Parameter(Mandatory=$true)][Guid]$JobId,
  [string]$ProjectRef = 'afasykrqtgkhqofdmcpp'
)
$ErrorActionPreference = 'Stop'
if ($JobId -eq [Guid]::Empty -or $ProjectRef -notmatch '^[a-z0-9]{20}$') { throw 'Invalid job or project.' }
if ($env:SUPABASE_SERVICE_ROLE_KEY -or $env:DATABASE_URL -or $env:SUPABASE_DB_PASSWORD -or $env:CROW_WORKER_TOKEN) {
  throw 'Use a clean terminal without privileged or worker credentials.'
}
$root = Split-Path -Parent $PSScriptRoot
$tools = @(Get-ChildItem -LiteralPath (Join-Path $root '.local-tools\ffmpeg') -Recurse -Filter ffmpeg.exe)
if ($tools.Count -ne 1 -or !(Test-Path -LiteralPath (Join-Path $tools[0].DirectoryName 'ffprobe.exe'))) {
  throw 'Install the verified workspace-local FFmpeg and ffprobe first.'
}
$ptr = [IntPtr]::Zero
$process = $null
Push-Location $root
try {
  $secret = Read-Host 'Paste the short-lived job capability at this hidden prompt' -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
  $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  if ($token -cnotmatch '^[0-9a-f]{64}$') { throw 'Invalid capability format.' }
  $start = New-Object System.Diagnostics.ProcessStartInfo
  $start.FileName = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
  $start.WorkingDirectory = $root
  $start.UseShellExecute = $false
  $start.Arguments = "scripts/process-briefings.mjs $($JobId.ToString()) https://$ProjectRef.supabase.co/functions/v1/briefing-worker"
  $start.EnvironmentVariables.Clear()
  foreach ($name in @('SystemRoot','WINDIR','TEMP','TMP')) {
    $value = [Environment]::GetEnvironmentVariable($name, 'Process')
    if ($value) { $start.EnvironmentVariables[$name] = $value }
  }
  $start.EnvironmentVariables['Path'] = "$($tools[0].DirectoryName);$env:Path"
  $start.EnvironmentVariables['CROW_WORKER_TOKEN'] = $token
  $process = [System.Diagnostics.Process]::Start($start)
  $start.EnvironmentVariables.Remove('CROW_WORKER_TOKEN')
  $process.WaitForExit()
  if ($process.ExitCode -ne 0) { throw 'Worker did not complete. Check broker state before retrying.' }
} finally {
  if ($start) { $start.EnvironmentVariables.Remove('CROW_WORKER_TOKEN') }
  if ($process) {
    if (!$process.HasExited -and !$process.WaitForExit(10000)) { $process.Kill(); $process.WaitForExit() }
    $process.Dispose()
  }
  if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  $token = $null
  $secret = $null
  Pop-Location
}
