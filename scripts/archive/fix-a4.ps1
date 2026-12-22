$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")
# 1) 比例下拉加 A4
$iSel=-1; for($i=0;$i -lt $L.Count;$i++){ if($L[$i].Contains('<select id="imgRatioSel"')){ $iSel=$i; break } }
$iClose=-1; for($i=$iSel;$i -lt $L.Count;$i++){ if($L[$i].Contains('</select>')){ $iClose=$i; break } }
if($iClose -ge 0){ $L=@($L[0..($iClose-1)]) + @('                <option value="a4">A4 纸张</option>') + @($L[$iClose..($L.Count-1)]); Write-Host "OK ratio L$($iClose+1)" } else { Write-Host 'MISS ratio' }
# 2) RATIO_SIZES 加 a4 组（横竖两档）
$iA4=-1; for($i=0;$i -lt $L.Count;$i++){ if($L[$i].Contains("'4:5': ['1088×1360']")){ $iA4=$i; break } }
if($iA4 -ge 0){ $L=@($L[0..$iA4]) + @("  'a4': ['1424×2016','2016×1424'],") + @($L[($iA4+1)..($L.Count-1)]); Write-Host "OK a4 sizes L$($iA4+1)" } else { Write-Host 'MISS a4 sizes' }
# 3) SIZE_NOTE 加 A4 备注
$iNote=-1; for($i=0;$i -lt $L.Count;$i++){ if($L[$i].Contains("'1088×1360': '≈1080p 4:5 社媒竖版'")){ $iNote=$i; break } }
if($iNote -ge 0){
  $L[$iNote]=$L[$iNote].Replace("'1088×1360': '≈1080p 4:5 社媒竖版'","'1088×1360': '≈1080p 4:5 社媒竖版',")
  $L=@($L[0..$iNote]) + @("  '1424×2016': 'A4 竖版',","  '2016×1424': 'A4 横版'") + @($L[($iNote+1)..($L.Count-1)])
  Write-Host "OK note L$($iNote+1)"
} else { Write-Host 'MISS note' }
[IO.File]::WriteAllText($f,($L -join $nl),(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match([IO.File]::ReadAllText($f),'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc4.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc4.js"; Write-Host "node-check exit=$LASTEXITCODE"
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines.Count;$i++){ if($lines[$i].StartsWith('- **2026-12-19** · 常用尺寸加社媒档')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · 比例加 A4 档：`ui/studio.html` 比例下拉加「A4 纸张」(a4)，RATIO_SIZES 增 a4 组横竖两档 1424×2016/2016×1424（16 倍数、≤2048，比例≈0.706 贴近 A4 的 0.707），SIZE_NOTE 加「A4 竖版/横版」备注。'
  $new=@($lines[0..($idx-1)]) + $entry + @($lines[$idx..($lines.Count-1)])
  [IO.File]::WriteAllLines($a,$new,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add ui/studio.html AGENT.md; git commit -m "比例加 A4 档含横竖常用尺寸"; git push; git log --oneline -1