@echo off
setlocal
set CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe
set FW=C:\Windows\Microsoft.NET\Framework64\v4.0.30319
set WPF=%FW%\WPF

"%CSC%" /nologo /target:exe /optimize+ /platform:x64 ^
  /out:"%~dp0..\SandhyaServer.exe" ^
  /r:"%FW%\System.dll" ^
  /r:"%FW%\System.Core.dll" ^
  /r:"%FW%\System.Data.dll" ^
  /r:"%FW%\System.Drawing.dll" ^
  /r:"%FW%\System.Windows.Forms.dll" ^
  /r:"%FW%\System.Web.Extensions.dll" ^
  /r:"%FW%\System.Net.Http.dll" ^
  /r:"%WPF%\UIAutomationClient.dll" ^
  /r:"%WPF%\UIAutomationTypes.dll" ^
  /r:"%WPF%\WindowsBase.dll" ^
  "%~dp0Models.cs" ^
  "%~dp0EdgeTtsDrm.cs" ^
  "%~dp0SandhyaTtsService.cs" ^
  "%~dp0AppDiscoveryAgent.cs" ^
  "%~dp0UiaAutomationAgent.cs" ^
  "%~dp0BossPlannerAgent.cs" ^
  "%~dp0Program.cs"

if errorlevel 1 (
  echo [Sandhya] Build failed.
  exit /b 1
)
echo [Sandhya] Build succeeded: SandhyaServer.exe
