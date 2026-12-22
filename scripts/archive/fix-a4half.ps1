$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")
# 1) a4 组加横竖半尺寸
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains("'a4': ['1424×2016','2016×1424'],") ){ $i=$k; break } }
if($i -ge 0){ $L[$i]=$L[$i].Replace("'a4': ['1424×2016','2016×1424'],","'a4': ['1424×2016','2016×1424','720×1024','1024×720'],"); Write-Host "OK a4 L$($i+1)" } else { Write-Host 'MISS a4' }
# 2) SIZE_NOTE 加备注
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains("'544×960': '≈1080p 竖屏半尺寸'") ){ $i=$k; break } }
if($i -ge 0){
  $L[$i]=$L[$i].Replace("'544×960': '≈1080p 竖屏半尺寸'","'544×960': '≈1080p 竖屏半尺寸',")
  $L=@($L[0..$i]) + @("  '720×1024': 'A4 竖版半尺寸',","  '1024×720': 'A4 横版半尺寸'") + @($L[($i+1)..($L.Count-1)])
  Write-Host "OK note L$($i+1)"
} else { Write-Host 'MISS note' }
[IO.File]::WriteAllText($f,($L -join $nl),(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match([IO.File]::ReadAllText($f),'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc8.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc8.js"; Write-Host "node-check exit=$LASTEXITCODE"
Select-String -Path $f -Pattern "'a4': \[|'720×1024'|'1024×720'" | ForEach-Object { "$($_.LineNumber): $($_.Line.Trim())" }
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines.Count;$i++){ if($lines[$i].StartsWith('- **2026-12-19** · 悬浮框 markdown')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · A4 组加半尺寸：RATIO_SIZES a4 组增 720×1024 竖 / 1024×720 横（A4 横竖的约一半，16 倍数），SIZE_NOTE 加备注。'
  $new=@($lines[0..($idx-1)]) + $entry + @($lines[$idx..($lines.Count-1)])
  [IO.File]::WriteAllLines($a,$new,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add ui/studio.html AGENT.md; git commit -m "A4 常用尺寸加横竖半尺寸档"; git push; git log --oneline -1