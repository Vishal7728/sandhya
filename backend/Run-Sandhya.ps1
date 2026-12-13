param(
    [int]$Port = 8765,
    [switch]$CompileOnly,
    [switch]$Tray
)
$ErrorActionPreference = 'Stop'

$backendDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $backendDir
$fw = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
$wpf = Join-Path $fw "WPF"

$cp = New-Object System.CodeDom.Compiler.CompilerParameters
$cp.GenerateInMemory = $true
$cp.GenerateExecutable = $false
$cp.CompilerOptions = "/optimize+"
[void]$cp.ReferencedAssemblies.Add("System.dll")
[void]$cp.ReferencedAssemblies.Add("System.Core.dll")
[void]$cp.ReferencedAssemblies.Add("System.Data.dll")
[void]$cp.ReferencedAssemblies.Add("System.Xml.dll")
[void]$cp.ReferencedAssemblies.Add("System.Drawing.dll")
[void]$cp.ReferencedAssemblies.Add("System.Windows.Forms.dll")
[void]$cp.ReferencedAssemblies.Add("System.Web.Extensions.dll")
[void]$cp.ReferencedAssemblies.Add("System.Net.Http.dll")

$speechDll = Get-ChildItem "C:\Windows\Microsoft.NET\assembly\GAC_MSIL\System.Speech" -Recurse -Filter "System.Speech.dll" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
if ($speechDll) {
    [void]$cp.ReferencedAssemblies.Add($speechDll)
} else {
    [void]$cp.ReferencedAssemblies.Add("System.Speech.dll")
}
[void]$cp.ReferencedAssemblies.Add((Join-Path $wpf "UIAutomationClient.dll"))
[void]$cp.ReferencedAssemblies.Add((Join-Path $wpf "UIAutomationTypes.dll"))
[void]$cp.ReferencedAssemblies.Add((Join-Path $wpf "WindowsBase.dll"))

[string[]]$sources = @(
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "Models.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "EdgeTtsDrm.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "SandhyaTtsService.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "AppDiscoveryAgent.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "UiaAutomationAgent.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "WebAndResearchAgent.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "WindowsSttEngine.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "BossPlannerAgent.cs"), [System.Text.Encoding]::UTF8)),
    ([System.IO.File]::ReadAllText((Join-Path $backendDir "Program.cs"), [System.Text.Encoding]::UTF8))
)

$provider = New-Object Microsoft.CSharp.CSharpCodeProvider
$results = $provider.CompileAssemblyFromSource($cp, $sources)

if ($results.Errors.HasErrors) {
    foreach ($err in $results.Errors) {
        Write-Error $err.ToString()
    }
    exit 1
}

if ($CompileOnly) {
    Write-Output "In-memory compilation succeeded."
    exit 0
}

$asm = $results.CompiledAssembly
$progType = $asm.GetType("Sandhya.Program")
$progType.GetMethod("SetRootPaths").Invoke($null, @([string]$rootDir))

if (-not $Tray) {
    $progType.GetMethod("Main").Invoke($null, @(,[string[]]@("--port", "$Port")))
    exit 0
}

# Background System Tray Host for Always-On Interactive Desktop Control
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$progType.GetMethod("StartServer").Invoke($null, @([int]$Port, $false))

$openStudio = {
    $edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
    $url = "http://localhost:$Port"
    if (Test-Path $edge) {
        Start-Process $edge -ArgumentList "--app=$url"
    } else {
        Start-Process $url
    }
}

$notify = New-Object System.Windows.Forms.NotifyIcon
$notify.Icon = [System.Drawing.SystemIcons]::Shield
$notify.Text = "Sandhya — Voice-Locked Laptop AI (http://localhost:$Port)"
$notify.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemOpen = $menu.Items.Add("Open Sandhya Studio")
$itemOpen.Add_Click($openStudio)

$startupLnk = Join-Path ([Environment]::GetFolderPath("Startup")) "SandhyaVoiceAssistant.lnk"
$itemAuto = $menu.Items.Add("Run Automatically at Startup")
$itemAuto.Checked = (Test-Path $startupLnk)
$itemAuto.Add_Click({
    if (Test-Path $startupLnk) {
        Remove-Item $startupLnk -Force -ErrorAction SilentlyContinue
        $itemAuto.Checked = $false
    } else {
        $sh = New-Object -ComObject WScript.Shell
        $sc = $sh.CreateShortcut($startupLnk)
        $sc.TargetPath = (Join-Path $rootDir "Start-Sandhya.bat")
        $sc.WorkingDirectory = $rootDir
        $sc.WindowStyle = 7
        $sc.Save()
        $itemAuto.Checked = $true
    }
})

$itemExit = $menu.Items.Add("Exit Sandhya")
$itemExit.Add_Click({
    $notify.Visible = $false
    $notify.Dispose()
    $progType.GetMethod("StopServer").Invoke($null, @())
    [System.Windows.Forms.Application]::Exit()
})

$notify.ContextMenuStrip = $menu
$notify.Add_DoubleClick($openStudio)
$notify.ShowBalloonTip(3000, "Sandhya is Active", "Listening in the background on port $Port.", [System.Windows.Forms.ToolTipIcon]::Info)

[System.Windows.Forms.Application]::Run()
