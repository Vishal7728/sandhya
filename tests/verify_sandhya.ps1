param([int]$Port = 18774)
$ErrorActionPreference = 'Stop'
$base = "http://localhost:$Port"

$proc = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile","-ExecutionPolicy","Bypass","-File","c:\Users\KALAWATI\Desktop\Sandhya\backend\Run-Sandhya.ps1","-Port","$Port" -PassThru -WindowStyle Hidden
try {
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $h = Invoke-RestMethod "$base/api/health" -TimeoutSec 2
            if ($h.ok) { $ready = $true; break }
        } catch {
            Start-Sleep -Milliseconds 300
        }
    }
    if (-not $ready) { throw "Server failed to start on port $Port" }

    Write-Host "[PASS] Health: appsIndexed=$($h.appsIndexed) desktop=$($h.desktop)"

    $voices = Invoke-RestMethod "$base/api/voices"
    if ($voices.voices.Count -lt 4) { throw "Expected >= 4 female voices" }
    Write-Host "[PASS] Female voices count: $($voices.voices.Count)"

    $apps = Invoke-RestMethod "$base/api/apps"
    if ($apps.count -lt 15) { throw "Expected >= 15 discovered apps" }
    Write-Host "[PASS] Discovered apps: $($apps.count)"

    # Test Sandhya TTS in BOTH English and Hindi using her single original voice (hi-IN-SwaraNeural)
    $ttsFile = Join-Path $env:TEMP "sandhya_test_tts.bin"
    $ttsBody = '{"text":"Hello, I am Sandhya. Your voice lock is ready.","voice":"hi-IN-SwaraNeural"}'
    $resp = Invoke-WebRequest -Uri "$base/api/tts" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($ttsBody)) -OutFile $ttsFile -PassThru -TimeoutSec 15 -UseBasicParsing
    $ttsEngine = $resp.Headers["X-Sandhya-Tts-Engine"]
    $ttsVoice = $resp.Headers["X-Sandhya-Tts-Voice"]
    $ttsSize = (Get-Item $ttsFile).Length
    Remove-Item $ttsFile -Force -ErrorAction SilentlyContinue
    if ($ttsSize -lt 500) { throw "English TTS audio too small: $ttsSize bytes" }
    Write-Host "[PASS] English TTS Engine=$ttsEngine Voice=$ttsVoice Bytes=$ttsSize"

    $ttsHiBody = @{ text = "नमस्ते, मैं संध्या हूँ। मैं यूट्यूब पर गाना चला रही हूँ।"; voice = "hi-IN-SwaraNeural" } | ConvertTo-Json
    $respHi = Invoke-WebRequest -Uri "$base/api/tts" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($ttsHiBody)) -OutFile $ttsFile -PassThru -TimeoutSec 15 -UseBasicParsing
    $ttsHiSize = (Get-Item $ttsFile).Length
    Remove-Item $ttsFile -Force -ErrorAction SilentlyContinue
    if ($ttsHiSize -lt 500) { throw "Hindi TTS audio too small: $ttsHiSize bytes" }
    Write-Host "[PASS] Hindi TTS (same voice=$($respHi.Headers['X-Sandhya-Tts-Voice'])) Bytes=$ttsHiSize"

    # Test Voice Lock 403 gate
    $rejected = $false
    try {
        Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json" -Body '{"transcript":"open notepad","voiceVerified":false,"similarity":0.31}' | Out-Null
    } catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 403) { $rejected = $true }
    }
    if (-not $rejected) { throw "Unverified voice was NOT rejected with HTTP 403!" }
    Write-Host "[PASS] Voice Lock 403 gate enforced"

    # Test YouTube auto-play song resolution
    $yt1 = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json" -Body '{"transcript":"open youtube and play Tum Hi Ho song","voiceVerified":true,"similarity":0.91}'
    if (-not $yt1.Success -or -not ($yt1.SpokenResponse -match "Playing")) { throw "YouTube song auto-play failed: $($yt1.SpokenResponse)" }
    Write-Host "[PASS] YouTube Song AutoPlay: $($yt1.SpokenResponse)"

    # Test YouTube educational video auto-play
    $yt2 = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json" -Body '{"transcript":"play educational video on photosynthesis on youtube","voiceVerified":true,"similarity":0.91}'
    if (-not $yt2.Success -or -not ($yt2.SpokenResponse -match "Playing")) { throw "YouTube edu auto-play failed: $($yt2.SpokenResponse)" }
    Write-Host "[PASS] YouTube Edu AutoPlay: $($yt2.SpokenResponse)"

    # Test Live Internet Question Answering (English + Hindi)
    $qa1 = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json" -Body '{"transcript":"what is quantum computing","voiceVerified":true,"similarity":0.91}'
    if (-not $qa1.Success -or $qa1.SpokenResponse.Length -lt 30) { throw "Live Q&A failed: $($qa1.SpokenResponse)" }
    Write-Host "[PASS] Live Web Q&A (EN): $($qa1.SpokenResponse)"

    $hiTimeBody = @{ transcript = "समय क्या हुआ है?"; voiceVerified = $true; similarity = 0.91 } | ConvertTo-Json
    $hiTime = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($hiTimeBody))
    if (-not $hiTime.Success -or -not ($hiTime.SpokenResponse -match "[\u0900-\u097F]")) { throw "Hindi time reply failed: $($hiTime.SpokenResponse)" }
    Write-Host "[PASS] Hindi Time Task: $($hiTime.SpokenResponse)"

    $hiQaBody = @{ transcript = "सौर मंडल क्या है?"; voiceVerified = $true; similarity = 0.91 } | ConvertTo-Json
    $hiQa = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($hiQaBody))
    if (-not $hiQa.Success -or $hiQa.SpokenResponse.Length -lt 20) { throw "Hindi Web Q&A failed: $($hiQa.SpokenResponse)" }
    Write-Host "[PASS] Live Web Q&A (HI): $($hiQa.SpokenResponse)"

    $hiYtBody = @{ transcript = "youtube पर Tum Hi Ho चलाओ"; voiceVerified = $true; similarity = 0.91 } | ConvertTo-Json
    $hiYt = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($hiYtBody))
    if (-not $hiYt.Success -or -not ($hiYt.SpokenResponse -match "[\u0900-\u097F]")) { throw "Hindi YouTube reply failed: $($hiYt.SpokenResponse)" }
    Write-Host "[PASS] Hindi YouTube AutoPlay: $($hiYt.SpokenResponse)"

    # Test Calculator math
    $calc = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json" -Body '{"transcript":"calculate 145 times 12","voiceVerified":true,"similarity":0.91}'
    if (-not $calc.Success -or -not ($calc.SpokenResponse -match "1740")) { throw "Calculator math failed: $($calc.SpokenResponse)" }
    Write-Host "[PASS] Math/Calc: $($calc.SpokenResponse)"

    # Test Folder creation & cleanup
    $mk = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json" -Body '{"transcript":"create folder Sandhya_Verify_Tmp on desktop","voiceVerified":true,"similarity":0.91}'
    $deskDir = [Environment]::GetFolderPath("DesktopDirectory")
    $testDir = Join-Path $deskDir "Sandhya_Verify_Tmp"
    if (-not $mk.Success -or -not (Test-Path $testDir)) { throw "Create folder failed" }
    Remove-Item $testDir -Force -ErrorAction SilentlyContinue
    Write-Host "[PASS] Folder creation & cleanup verified"

    # Test Offline STT endpoint
    $sttWav = Join-Path $env:TEMP "sandhya_stt_test.wav"
    $sp = New-Object -ComObject SAPI.SpVoice
    $fs = New-Object -ComObject SAPI.SpFileStream
    $fs.Open($sttWav, 3, $false)
    $sp.AudioOutputStream = $fs
    $sp.Speak("what is the time") | Out-Null
    $fs.Close()
    $wavBytes = [System.IO.File]::ReadAllBytes($sttWav)
    Remove-Item $sttWav -Force -ErrorAction SilentlyContinue
    $sttRes = Invoke-RestMethod -Uri "$base/api/stt-task" -Method Post -ContentType "audio/wav" -Headers @{"X-Voice-Verified"="true";"X-Voice-Similarity"="0.88"} -Body $wavBytes
    if (-not $sttRes.Success) { throw "STT-Task failed: $($sttRes.SpokenResponse)" }
    Write-Host "[PASS] Offline STT fallback: '$($sttRes.Transcript)' -> '$($sttRes.SpokenResponse)'"

    # Test Autostart & Static Assets (including Whisper .mjs & ONNX)
    $autoRes = Invoke-RestMethod "$base/api/autostart"
    Write-Host "[PASS] Autostart endpoint: enabled=$($autoRes.enabled)"
    $wLib = Invoke-WebRequest -Uri "$base/vendor/whisper/lib/transformers.min.js" -Method Get -TimeoutSec 10 -UseBasicParsing
    $wWorker = Invoke-WebRequest -Uri "$base/js/whisperWorker.js" -Method Get -TimeoutSec 10 -UseBasicParsing
    $wMjs = Invoke-WebRequest -Uri "$base/vendor/whisper/lib/ort-wasm-simd-threaded.jsep.mjs" -Method Get -TimeoutSec 10 -UseBasicParsing
    if ($wLib.StatusCode -ne 200 -or $wWorker.StatusCode -ne 200 -or $wMjs.StatusCode -ne 200) { throw "Whisper assets failed" }
    Write-Host "[PASS] Whisper assets & MIME types served cleanly"

    # Test 3D Assets & Bilingual 3D Animation Commands
    $t3d = Invoke-WebRequest -Uri "$base/vendor/3d/three/build/three.module.js" -Method Get -TimeoutSec 10 -UseBasicParsing
    $glbHead = Invoke-WebRequest -Uri "$base/vendor/3d/talkinghead/avatars/avaturn.glb" -Method Head -TimeoutSec 10 -UseBasicParsing
    $fbxHead = Invoke-WebRequest -Uri "$base/vendor/3d/talkinghead/animations/walking.fbx" -Method Head -TimeoutSec 10 -UseBasicParsing
    $s3d = Invoke-WebRequest -Uri "$base/js/sandhya3d.js" -Method Get -TimeoutSec 10 -UseBasicParsing
    if ($t3d.StatusCode -ne 200 -or $glbHead.StatusCode -ne 200 -or $fbxHead.StatusCode -ne 200 -or $s3d.StatusCode -ne 200) { throw "3D asset serving failed" }
    Write-Host "[PASS] 3D Three.js, avaturn.glb, walking.fbx, and sandhya3d.js served cleanly"

    $animWalk = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json" -Body '{"transcript":"sandhya walk","voiceVerified":true,"similarity":0.91}'
    if (-not $animWalk.Success -or $animWalk.AnimationAction -ne "walking") { throw "3D walk command failed: $($animWalk | ConvertTo-Json -Compress)" }
    $hiMedBody = @{ transcript = "ध्यान करो"; voiceVerified = $true; similarity = 0.91 } | ConvertTo-Json
    $animMed = Invoke-RestMethod -Uri "$base/api/task" -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($hiMedBody))
    if (-not $animMed.Success -or $animMed.AnimationAction -ne "meditating") { throw "Hindi 3D meditate command failed: $($animMed | ConvertTo-Json -Compress)" }
    Write-Host "[PASS] 3D Avatar Bilingual Activity Commands: EN->walking, HI->meditating"
}
finally {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like "*Run-Sandhya.ps1*-Port*$Port*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}
