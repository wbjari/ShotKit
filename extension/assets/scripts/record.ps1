# Shotkit - run ffmpeg screen recording on Windows and stop it gracefully.
# Runs detached. Env: SK_FFMPEG = ffmpeg.exe path, SK_ARGS = ffmpeg argument string,
#                     SK_STOP = stop-file path (create it to stop), SK_DONE = file written on exit,
#                     SK_LOG = ffmpeg log path.
$ErrorActionPreference = 'Stop'
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $env:SK_FFMPEG
$psi.Arguments = $env:SK_ARGS
$psi.UseShellExecute = $false
$psi.RedirectStandardInput = $true
$psi.RedirectStandardError = $true
$psi.CreateNoWindow = $true
$p = New-Object System.Diagnostics.Process
$p.StartInfo = $psi
$log = New-Object System.Text.StringBuilder
$handler = Register-ObjectEvent -InputObject $p -EventName ErrorDataReceived -Action { if ($EventArgs.Data) { [void]$Event.MessageData.AppendLine($EventArgs.Data) } } -MessageData $log
[void]$p.Start()
$p.BeginErrorReadLine()

while (-not $p.HasExited -and -not (Test-Path -LiteralPath $env:SK_STOP)) { Start-Sleep -Milliseconds 200 }

if (-not $p.HasExited) {
  # 'q' makes ffmpeg finish the file properly (moov atom etc).
  $p.StandardInput.Write('q')
  $p.StandardInput.Flush()
  if (-not $p.WaitForExit(20000)) { $p.Kill() }
}
$p.WaitForExit()
Unregister-Event -SourceIdentifier $handler.Name -ErrorAction SilentlyContinue
if ($env:SK_LOG) { Set-Content -LiteralPath $env:SK_LOG -Value $log.ToString() -Encoding UTF8 }
Remove-Item -LiteralPath $env:SK_STOP -ErrorAction SilentlyContinue
Set-Content -LiteralPath $env:SK_DONE -Value $p.ExitCode
