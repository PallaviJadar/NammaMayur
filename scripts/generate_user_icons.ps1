Add-Type -AssemblyName System.Drawing

$sourcePath = "C:\NM\Logo.png"
if (-not (Test-Path $sourcePath)) {
    $sourcePath = "C:\NM\I1HD-2026-main\apps\user-app\assets\icon.png"
}

Write-Host "Using master logo source: $sourcePath"
$sourceImg = [System.Drawing.Image]::FromFile($sourcePath)

$densities = @(
    @{ Name = "mdpi";    Size = 48;  ForeSize = 108 },
    @{ Name = "hdpi";    Size = 72;  ForeSize = 162 },
    @{ Name = "xhdpi";   Size = 96;  ForeSize = 216 },
    @{ Name = "xxhdpi";  Size = 144; ForeSize = 324 },
    @{ Name = "xxxhdpi"; Size = 192; ForeSize = 432 }
)

$resDir = "C:\NM\I1HD-2026-main\apps\user-app\android\app\src\main\res"

function Create-ForegroundIcon($image, $canvasSize, $targetPath) {
    $bmp = New-Object System.Drawing.Bitmap $canvasSize, $canvasSize, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graph = [System.Drawing.Graphics]::FromImage($bmp)
    $graph.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graph.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graph.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graph.Clear([System.Drawing.Color]::Transparent)

    # Safe zone for adaptive icons is inner 72%
    $contentSize = [math]::Round($canvasSize * 0.72)
    $offset = [math]::Round(($canvasSize - $contentSize) / 2)

    $graph.DrawImage($image, $offset, $offset, $contentSize, $contentSize)
    $bmp.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $graph.Dispose()
    $bmp.Dispose()
}

function Create-LauncherIcon($image, $canvasSize, $targetPath, [bool]$isRound) {
    $bmp = New-Object System.Drawing.Bitmap $canvasSize, $canvasSize, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graph = [System.Drawing.Graphics]::FromImage($bmp)
    $graph.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graph.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graph.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graph.Clear([System.Drawing.Color]::Transparent)

    $whiteBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)

    if ($isRound) {
        # Fill circle
        $graph.FillEllipse($whiteBrush, 0, 0, $canvasSize, $canvasSize)
        $contentSize = [math]::Round($canvasSize * 0.78)
        $offset = [math]::Round(($canvasSize - $contentSize) / 2)
        $graph.DrawImage($image, $offset, $offset, $contentSize, $contentSize)
    } else {
        # Fill rounded rect or full canvas with clean white
        # Use corner radius ~20% of canvasSize
        $radius = [math]::Round($canvasSize * 0.18)
        $path = New-Object System.Drawing.Drawing2D.GraphicsPath
        $diameter = $radius * 2
        $rect = New-Object System.Drawing.Rectangle 0, 0, $canvasSize, $canvasSize
        $path.AddArc(0, 0, $diameter, $diameter, 180, 90)
        $path.AddArc($canvasSize - $diameter, 0, $diameter, $diameter, 270, 90)
        $path.AddArc($canvasSize - $diameter, $canvasSize - $diameter, $diameter, $diameter, 0, 90)
        $path.AddArc(0, $canvasSize - $diameter, $diameter, $diameter, 90, 90)
        $path.CloseFigure()
        $graph.FillPath($whiteBrush, $path)
        $path.Dispose()

        $contentSize = [math]::Round($canvasSize * 0.82)
        $offset = [math]::Round(($canvasSize - $contentSize) / 2)
        $graph.DrawImage($image, $offset, $offset, $contentSize, $contentSize)
    }

    $whiteBrush.Dispose()
    $bmp.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $graph.Dispose()
    $bmp.Dispose()
}

foreach ($d in $densities) {
    $targetDir = Join-Path $resDir "mipmap-$($d.Name)"
    if (-not (Test-Path $targetDir)) {
        New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
    }

    # Remove all legacy/dummy .webp icons
    Get-ChildItem -Path $targetDir -Filter "ic_launcher*.webp" | Remove-Item -Force

    $iconPath = Join-Path $targetDir "ic_launcher.png"
    $roundPath = Join-Path $targetDir "ic_launcher_round.png"
    $forePath = Join-Path $targetDir "ic_launcher_foreground.png"

    Create-LauncherIcon $sourceImg $d.Size $iconPath $false
    Create-LauncherIcon $sourceImg $d.Size $roundPath $true
    Create-ForegroundIcon $sourceImg $d.ForeSize $forePath

    Write-Host "Generated $($d.Name) icons ($($d.Size)x$($d.Size) and foreground $($d.ForeSize)x$($d.ForeSize))"
}

# Also generate high-res adaptive-icon.png for Expo assets (1024x1024 with 72% logo safe zone on transparent)
$expoAdaptivePath = "C:\NM\I1HD-2026-main\apps\user-app\assets\adaptive-icon.png"
Create-ForegroundIcon $sourceImg 1024 $expoAdaptivePath
Write-Host "Updated $expoAdaptivePath (1024x1024 adaptive foreground)"

$sourceImg.Dispose()
Write-Host "Successfully generated all launcher icons for NammaMayur Customer App!"

