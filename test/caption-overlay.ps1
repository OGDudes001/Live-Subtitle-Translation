$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)

$window = [Windows.Window]::new()
$window.WindowStyle = 'None'
$window.AllowsTransparency = $true
$window.Background = [Windows.Media.Brushes]::Transparent
$window.ResizeMode = 'NoResize'
$window.ShowInTaskbar = $false
$window.ShowActivated = $false
$window.Topmost = $true

$area = [Windows.SystemParameters]::WorkArea
$window.Width = [Math]::Min(850, $area.Width - 32)
$window.SizeToContent = 'Height'
$window.Left = $area.Left + ($area.Width - $window.Width) / 2
$window.Top = $area.Bottom - 180

$caption = [Windows.Controls.TextBlock]::new()
$caption.TextWrapping = 'Wrap'
$caption.TextAlignment = 'Center'
$caption.Foreground = [Windows.Media.Brushes]::White
$caption.FontSize = 28
$caption.FontWeight = [Windows.FontWeights]::SemiBold
$caption.Padding = [Windows.Thickness]::new(12, 8, 12, 8)
$shadow = [Windows.Media.Effects.DropShadowEffect]::new()
$shadow.Color = [Windows.Media.Colors]::Black
$shadow.BlurRadius = 8
$shadow.ShadowDepth = 1
$shadow.Opacity = 1
$caption.Effect = $shadow
$window.Content = $caption
$caption.Add_MouseLeftButtonDown({ $window.DragMove() })

$app = [Windows.Application]::new()
$app.ShutdownMode = 'OnExplicitShutdown'
$inputReader = [IO.StreamReader]::new([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)
$script:nextLine = $inputReader.ReadLineAsync()
$timer = [Windows.Threading.DispatcherTimer]::new()
$timer.Interval = [TimeSpan]::FromMilliseconds(40)
$timer.Add_Tick({
    while ($script:nextLine.IsCompleted) {
        $line = $script:nextLine.GetAwaiter().GetResult()
        if ($null -eq $line) {
            $timer.Stop()
            $app.Shutdown()
            return
        }
        $script:nextLine = $inputReader.ReadLineAsync()
        $caption.Text = [string](ConvertFrom-Json -InputObject $line).text
        if ([string]::IsNullOrWhiteSpace($caption.Text)) {
            $window.Hide()
        } elseif (!$window.IsVisible) {
            $window.Show()
        }
    }
})
$window.Add_Closed({ $app.Shutdown() })
Write-Output 'ready'
$timer.Start()
[void]$app.Run()
