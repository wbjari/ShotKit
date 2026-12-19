# Shotkit - put a capture on the Windows clipboard
# Env: SK_IN = file path, SK_KIND = image | file
# Images go on the clipboard as bitmap + PNG + file reference, so they paste
# into chat apps, Office and Explorer alike. Other files go on as a file reference.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$data = New-Object System.Windows.Forms.DataObject
$files = New-Object System.Collections.Specialized.StringCollection
[void]$files.Add($env:SK_IN)
$data.SetFileDropList($files)

if ($env:SK_KIND -eq 'image') {
  $bytes = [System.IO.File]::ReadAllBytes($env:SK_IN)
  $ms = New-Object System.IO.MemoryStream(, $bytes)
  $img = [System.Drawing.Image]::FromStream($ms)
  $data.SetImage($img)
  $png = New-Object System.IO.MemoryStream
  $img.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
  $data.SetData('PNG', $false, $png)
}

[System.Windows.Forms.Clipboard]::SetDataObject($data, $true)
'OK'
