$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")
$adds=@(
 @("'1920×1920','2048×2048'],","'1920×1920','2048×2048','1088×1088'],"),
 @("'1792×1008','2048×1152'],","'1792×1008','2048×1152','1920×1088'],"),
 @("'1008×1792','1152×2048'],","'1008×1792','1152×2048','1088×1920'],"),
 @("'1152×1728','1344×2016']","'1152×1728','1344×2016']," + $nl + "  '4:5': ['1088×1360'],")
)
foreach($a in $adds){ $hit=$false; for($i=0;$i -lt $L.Count;$i++){ if($L[$i].Contains($a[0])){ $L[$i]=$L[$i].Replace($a[0],$a[1]); Write-Host "OK add"; $hit=$true; break } }; if(-not $hit){ Write-Host "MISS add" } }
$iR=-1; for($i=0;$i -lt $L.Count;$i++){ if($L[$i].Contains('const RATIO_SIZES = {')){ $iR=$i; break } }
$iEnd=-1; for($i=$iR;$i -lt $L.Count;$i++){ if($L[$i].Trim() -eq '};'){ $iEnd=$i; break } }
$note=@(
'const SIZE_NOTE = {',
"  '1088×1088': '≈1080p 方图',",
"  '1920×1088': '≈1080p 横屏',",
"  '1088×1920': '≈1080p 竖屏壁纸',",
"  '1088×1360': '≈1080p 4:5 社媒竖版'",
'};'
)
if($iEnd -ge 0){ $L=@($L[0..$iEnd]) + $note + @($L[($iEnd+1)..($L.Count-1)]); Write-Host "OK note L$($iEnd+1)" } else { Write-Host 'MISS note' }
$iOpt=-1; for($i=0;$i -lt $L.Count;$i++){ if($L[$i].Contains('items.map(s=>')){ $iOpt=$i; break } }
if($iOpt -ge 0){
  $old=$L[$iOpt]
  $new=$old.Replace(">'+s+'</option>", ">'+s+(SIZE_NOTE[s]?' · '+SIZE_NOTE[s]:'')+'</option>")
  if($new -ne $old){ $L[$iOpt]=$new; Write-Host "OK opt L$($iOpt+1)" } else { Write-Host 'MISS opt' }
} else { Write-Host 'MISS opt line' }
$iSel=-1; for($i=0;$i -lt $L.Count;$i++){ if($L[$i].Contains('<select id="imgRatioSel"')){ $iSel=$i; break } }
$iClose=-1; for($i=$iSel;$i -lt $L.Count;$i++){ if($L[$i].Contains('</select>')){ $iClose=$i; break } }
if($iClose -ge 0){ $L=@($L[0..($iClose-1)]) + @('                <option value="4:5">竖屏 4:5</option>') + @($L[$iClose..($L.Count-1)]); Write-Host "OK ratio L$($iClose+1)" } else { Write-Host 'MISS ratio' }
[IO.File]::WriteAllText($f,($L -join $nl),(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match([IO.File]::ReadAllText($f),'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc3.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc3.js"; Write-Host "node-check exit=$LASTEXITCODE"
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines.Count;$i++){ if($lines[$i].StartsWith('- **2026-12-19** · 修复：步骤框')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · 常用尺寸加社媒档：RATIO_SIZES 增 1088×1088/1920×1088/1088×1920 与 4:5 组 1088×1360，比例下拉加竖屏 4:5；SIZE_NOTE 备注表让选项带「≈1080p 方图」等大白话标注（option value 仍纯 W×H）。'
  $new=@($lines[0..($idx-1)]) + $entry + @($lines[$idx..($lines.Count-1)])
  [IO.File]::WriteAllLines($a,$new,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add ui/studio.html AGENT.md; git commit -m "常用尺寸加社媒档与大白话备注"; git push; git log --oneline -1