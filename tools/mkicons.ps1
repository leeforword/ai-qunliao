Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\public'
$glyph = [string][char]0x7FA4
function New-Icon($size, $file) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear([System.Drawing.Color]::FromArgb(155, 44, 44))
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(110, 255, 255, 255), [single]($size * 0.018))
  $m = [single]($size * 0.08)
  $g.DrawRectangle($pen, [single]$m, [single]$m, [single]($size - 2 * $m), [single]($size - 2 * $m))
  $font = New-Object System.Drawing.Font('SimSun', [single]($size * 0.5), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = 'Center'
  $sf.LineAlignment = 'Center'
  $rect = [System.Drawing.RectangleF]::new([single]0, [single]($size * 0.02), [single]$size, [single]$size)
  $g.DrawString($glyph, $font, [System.Drawing.Brushes]::White, $rect, $sf)
  $g.Dispose()
  $bmp.Save((Join-Path $out $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
New-Icon 512 'icon-512.png'
New-Icon 192 'icon-192.png'
New-Icon 180 'apple-touch-icon.png'
New-Icon 32 'favicon-32.png'
Write-Output 'icons done'
