$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")

# 1) 语音：停止后丢弃结果（插在 const url = API + d.url... 之前）
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('const url = API + d.url.replace')){ $i=$k; break } }
if($i -ge 0){
  $ind= if($L[$i] -match '^(\s+)'){$Matches[1]}else{''}
  $L=@($L[0..($i-1)]) + @($ind+'if (window.__voiceStopped) { window.__voiceStopped = false; return; }', ($ind+'disarmStop(btn);')) + @($L[$i..($L.Count-1)])
  Write-Host "OK voice stop-check L$($i+1)"
} else { Write-Host 'MISS voice stop-check' }

$raw=$L -join $nl

# 2) 视频轮询复位点解除停止态（单引号四连引号=两个引号）
$old='if(btn) btn.dataset.selfRunning = ' + "'';"
$new='if(btn) btn.dataset.selfRunning = ' + "''; disarmStop(btn);"
$n=([regex]::Matches($raw,[regex]::Escape($old))).Count
if($n -ge 1){ $raw=$raw.Replace($old,$new); Write-Host "OK video disarm x$n" } else { Write-Host "MISS video disarm n=$n" }

# 3) musGo / voiceGo / imgGo 绑定改 stopClick（单引号串避免 $() 求值）
$bind=@(
  @('$(''#musGo'') && $(''#musGo'').addEventListener(''click'', renderMusic);', '$(''#musGo'') && $(''#musGo'').addEventListener(''click'', () => stopClick($(''#musGo''), renderMusic));'),
  @('$(''#voiceGo'') && $(''#voiceGo'').addEventListener(''click'', renderVoice);', '$(''#voiceGo'') && $(''#voiceGo'').addEventListener(''click'', () => stopClick($(''#voiceGo''), renderVoice));'),
  @('if (goImage) goImage.addEventListener(''click'', renderImage);', 'if (goImage) goImage.addEventListener(''click'', () => stopClick(goImage, renderImage));')
)
foreach($p in $bind){
  $n=([regex]::Matches($raw,[regex]::Escape($p[0]))).Count
  if($n -eq 1){ $raw=$raw.Replace($p[0],$p[1]); Write-Host "OK bind $($p[0].Substring(0,[Math]::Min(28,$p[0].Length)))" } else { Write-Host "MISS bind n=$n : $($p[0].Substring(0,[Math]::Min(60,$p[0].Length)))" }
}

[IO.File]::WriteAllText($f,$raw,(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match($raw,'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc13.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc13.js"; Write-Host "node-check exit=$LASTEXITCODE"
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines.Count;$i++){ if($lines[$i].StartsWith('- **2026-12-19** · 修复＋调整')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · 停止按钮＋跳转不自动生图：① 资产库跳转后生成按钮直接可用、不再改参数自动生图；② 图像/视频/音乐/语音生成中按钮变「停止」，点击停止（图像走后端 cancel，其余停轮询复位 UI）。纯 UI，刷新生效。'
  $new=@($lines[0..($idx-1)]) + $entry + @($lines[$idx..($lines.Count-1)])
  [IO.File]::WriteAllLines($a,$new,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add ui/studio.html AGENT.md; git commit -m "停止按钮＋跳转不自动生图"; git push; git log --oneline -1