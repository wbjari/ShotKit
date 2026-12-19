# Shotkit - toggle desktop icons on Windows (same as right-click > View > Show desktop icons)
# Prints HIDDEN or VISIBLE (the new state).
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class SkDesk {
  [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);
  public static IntPtr DefView() {
    IntPtr progman = FindWindow("Progman", null);
    IntPtr view = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
    IntPtr worker = IntPtr.Zero;
    while (view == IntPtr.Zero) {
      worker = FindWindowEx(IntPtr.Zero, worker, "WorkerW", null);
      if (worker == IntPtr.Zero) break;
      view = FindWindowEx(worker, IntPtr.Zero, "SHELLDLL_DefView", null);
    }
    return view;
  }
}
"@
$view = [SkDesk]::DefView()
if ($view -eq [IntPtr]::Zero) { throw 'Desktop window not found' }
# WM_COMMAND 0x7402 = toggle "Show desktop icons"
[SkDesk]::SendMessage($view, 0x111, [IntPtr]0x7402, [IntPtr]::Zero) | Out-Null
Start-Sleep -Milliseconds 300
$hidden = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -Name HideIcons -ErrorAction SilentlyContinue).HideIcons
if ($hidden -eq 1) { 'HIDDEN' } else { 'VISIBLE' }
