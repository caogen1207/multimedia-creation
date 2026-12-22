$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")
# 1) 16:9 组加 960×544（1920×1088 的一半）
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains("'2048×1152','1920×1088'],") ){ $i=$k; break } }
if($i -ge 0){ $L[$i]=$L[$i].Replace("'2048×1152','1920×1088'],","'2048×1152','1920×1088','960×544'],"); Write-Host "OK 16:9 L$($i+1)" } else { Write-Host 'MISS 16:9' }
# 2) 9:16 组加 544×960（1088×1920 的一半）
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains("'1008×1792','1152×2048','1088×1920'],") ){ $i=$k; break } }
if($i -ge 0){ $L[$i]=$L[$i].Replace("'1008×1792','1152×2048','1088×1920'],","'1008×1792','1152×2048','1088×1920','544×960'],"); Write-Host "OK 9:16 L$($i+1)" } else { Write-Host 'MISS 9:16' }
# 3) SIZE_NOTE 加备注
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains("'2016×1424': 'A4 横版'") ){ $i=$k; break } }
if($i -ge 0){
  $L[$i]=$L[$i].Replace("'2016×1424': 'A4 横版'","'2016×1424': 'A4 横版',")
  $L=@($L[0..$i]) + @("  '960×544': '≈1080p 横屏半尺寸',","  '544×960': '≈1080p 竖屏半尺寸'") + @($L[($i+1)..($L.Count-1)])
  Write-Host "OK note L$($i+1)"
} else { Write-Host 'MISS note' }
[IO.File]::WriteAllText($f,($L -join $nl),(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match([IO.File]::ReadAllText($f),'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc6.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc6.js"; Write-Host "node-check exit=$LASTEXITCODE"
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines.Count;$i++){ if($lines[$i].StartsWith('- **2026-12-19** · 补：RATIO_SIZES')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · 常用尺寸加半尺寸档：16:9 组加 960×544、9:16 组加 544×960（1080p 横竖的精确一半，16 倍数），SIZE_NOTE 加备注。'
  $new=@($lines[0..($idx-1)]) + $entry + @($lines[$idx..($lines.Count-1)])
  [IO.File]::WriteAllLines($a,$new,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add ui/studio.html AGENT.md; git commit -m "常用尺寸加 1080p 半尺寸横竖档"; git push; git log --oneline -1