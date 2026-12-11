Add-Type -AssemblyName System.Drawing

$sourcePath = "C:\NM\Logo.png"
if (-not (Test-Path $sourcePath)) {
    Write-Error "Logo not found at $sourcePath"
    exit 1
}

$sourceImg = [System.Drawing.Image]::FromFile($sourcePath)

$densities = @(
    @{ Name = "mdpi"; Size = 48; ForeSize = 108 },
    @{ Name = "hdpi"; Size = 72; ForeSize = 162 },
    @{ Name = "xhdpi"; Size = 96; ForeSize = 216 },
    @{ Name = "xxhdpi"; Size = 144; ForeSize = 324 },
    @{ Name = "xxxhdpi"; Size = 192; ForeSize = 432 }
)

$resDir = "C:\NM\I1HD-2026-main\apps\admin-app\android\app\src\main\res"

function Resize-Image($image, $width, $height, $targetPath) {
    $bmp = New-Object System.Drawing.Bitmap $width, $height
    $graph = [System.Drawing.Graphics]::FromImage($bmp)
    $graph.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graph.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graph.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graph.Clear([System.Drawing.Color]::Transparent)
    $graph.DrawImage($image, 0, 0, $width, $height)
    $bmp.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $graph.Dispose()
    $bmp.Dispose()
}

foreach ($d in $densities) {
    $targetDir = Join-Path $resDir "mipmap-$($d.Name)"
    if (-not (Test-Path $targetDir)) {
        New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    }

    # Clean old webp icons
    Get-ChildItem -Path $targetDir -Filter "ic_launcher*.webp" | Remove-Item -Force

    $iconPath = Join-Path $targetDir "ic_launcher.png"
    $roundPath = Join-Path $targetDir "ic_launcher_round.png"
    $forePath = Join-Path $targetDir "ic_launcher_foreground.png"

    Resize-Image $sourceImg $d.Size $d.Size $iconPath
    Resize-Image $sourceImg $d.Size $d.Size $roundPath
    Resize-Image $sourceImg $d.ForeSize $d.ForeSize $forePath

    Write-Host "Generated $($d.Name) icons ($($d.Size)x$($d.Size) and fore: $($d.ForeSize)x$($d.ForeSize))"
}

$sourceImg.Dispose()

# Copy to expo assets
Copy-Item $sourcePath "C:\NM\I1HD-2026-main\apps\admin-app\assets\icon.png" -Force
Copy-Item $sourcePath "C:\NM\I1HD-2026-main\apps\admin-app\assets\adaptive-icon.png" -Force
Copy-Item $sourcePath "C:\NM\I1HD-2026-main\apps\admin-app\assets\logo.png" -Force

Write-Host "Successfully applied NammaMayur Logo to Admin App!"
