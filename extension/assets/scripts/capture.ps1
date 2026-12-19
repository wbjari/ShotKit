# Shotkit - screen capture for Windows
# Env: SK_MODE = area | window | fullscreen, SK_OUT = output PNG path,
#      SK_TIMEOUT = seconds to wait for an area selection (default 60)
# Prints OK on success, CANCELLED when the user aborted.
$ErrorActionPreference = 'Stop'

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class SkNative {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out RECT rect, int size);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

# Per-monitor DPI awareness so coordinates are physical pixels on scaled displays.
try { [SkNative]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null } catch { [SkNative]::SetProcessDPIAware() | Out-Null }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing

function Save-Region([int]$x, [int]$y, [int]$w, [int]$h) {
  if ($w -le 0 -or $h -le 0) { throw "Empty capture region" }
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($x, $y, 0, 0, $bmp.Size)
  $g.Dispose()
  $bmp.Save($env:SK_OUT, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

switch ($env:SK_MODE) {
  'fullscreen' {
    # The monitor the mouse cursor is on.
    $screen = [System.Windows.Forms.Screen]::FromPoint([System.Windows.Forms.Cursor]::Position)
    $b = $screen.Bounds
    Save-Region $b.X $b.Y $b.Width $b.Height
    'OK'
  }
  'window' {
    $h = [SkNative]::GetForegroundWindow()
    $r = New-Object SkNative+RECT
    # DWMWA_EXTENDED_FRAME_BOUNDS (9) excludes the invisible resize borders.
    $hr = [SkNative]::DwmGetWindowAttribute($h, 9, [ref]$r, [System.Runtime.InteropServices.Marshal]::SizeOf($r))
    if ($hr -ne 0) { [SkNative]::GetWindowRect($h, [ref]$r) | Out-Null }
    Save-Region $r.Left $r.Top ($r.Right - $r.Left) ($r.Bottom - $r.Top)
    'OK'
  }
  'area' {
    # Use the built-in Windows snipping overlay, then pick the result up from the clipboard.
    $timeout = 60
    if ($env:SK_TIMEOUT) { $timeout = [int]$env:SK_TIMEOUT }

    # Only one pending area capture at a time: a new one ends the previous one, so a
    # single snip can never be saved by two captures.
    if ($env:SK_LOCK) {
      if (Test-Path -LiteralPath $env:SK_LOCK) {
        $old = 0
        if ([int]::TryParse((Get-Content -LiteralPath $env:SK_LOCK -Raw).Trim(), [ref]$old) -and $old -ne $PID) {
          Get-Process -Id $old -ErrorAction SilentlyContinue |
            Where-Object { $_.ProcessName -eq 'powershell' } |
            Stop-Process -Force -ErrorAction SilentlyContinue
        }
      }
      Set-Content -LiteralPath $env:SK_LOCK -Value $PID
    }

    function Read-ClipboardImage {
      try {
        if ([System.Windows.Forms.Clipboard]::ContainsImage()) { return [System.Windows.Forms.Clipboard]::GetImage() }
        # Some snipping tool versions only offer a PNG stream.
        $png = [System.Windows.Forms.Clipboard]::GetData('PNG')
        if ($png -is [System.IO.Stream]) { return [System.Drawing.Image]::FromStream($png) }
      } catch { }
      return $null
    }

    try {
      $before = [SkNative]::GetClipboardSequenceNumber()
      Start-Process 'ms-screenclip:'
      $deadline = (Get-Date).AddSeconds($timeout)
      $changed = $false
      while ((Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 150
        # Once the clipboard has changed, keep trying to read the image until the deadline:
        # the snipping tool can take several seconds to render it (e.g. on a cold start).
        if (-not $changed) { $changed = [SkNative]::GetClipboardSequenceNumber() -ne $before }
        if ($changed) {
          $img = Read-ClipboardImage
          if ($img) {
            $img.Save($env:SK_OUT, [System.Drawing.Imaging.ImageFormat]::Png)
            'OK'
            exit 0
          }
        }
      }
      'CANCELLED'
    } finally {
      if ($env:SK_LOCK -and (Test-Path -LiteralPath $env:SK_LOCK)) {
        if ((Get-Content -LiteralPath $env:SK_LOCK -Raw).Trim() -eq "$PID") { Remove-Item -LiteralPath $env:SK_LOCK -Force }
      }
    }
  }
  default { throw "Unknown SK_MODE '$($env:SK_MODE)'" }
}
