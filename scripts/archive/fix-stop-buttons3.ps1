$repo='D:\AI\deepseek\plugins\dsh-qwen-studio-custom'
$f="$repo\ui\studio.html"
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}

# 1) 修帮助函数里被 PS 吃掉的引号：const btn=#xxx; / const ph=#xxx;
$raw=$raw.Replace('const btn=#musGo;','const btn=' + "'#musGo';")
$raw=$raw.Replace('const btn=#voiceGo;','const btn=' + "'#voiceGo';")
$raw=$raw.Replace('const btn=#imgGo;','const btn=' + "'#imgGo';")
$raw=$raw.Replace('const btn=#vidGo;','const btn=' + "'#vidGo';")
$raw=$raw.Replace('const ph=#musPlaceholder;','const ph=' + "'#musPlaceholder';")
$raw=$raw.Replace('const ph=#voicePlaceholder;','const ph=' + "'#voicePlaceholder';")
$raw=$raw.Replace('const bx=#imgStepsBox;','const bx=' + "'#imgStepsBox';")

# 2) 从 a33693f 取回被截断的后半段（setStudioBusy(true,'语音合成') 之后的全部）
$oldRaw=(git -C $repo show 'a33693f:ui/studio.html') -join "`n"
$OL=@($oldRaw -split "`r?`n")
$oi=-1; for($k=0;$k -lt $OL.Count;$k++){ if($OL[$k].Contains("setStudioBusy(true, '语音合成');")){ $oi=$k; break } }
if($oi -ge 0){
  $tail=@($OL[($oi+1)..($OL.Count-1)])
  Write-Host "OK tail $($tail.Count) lines from a33693f L$($oi+2)"
} else { Write-Host 'MISS tail anchor'; $tail=@() }

# 3) 当前文件应以 setStudioBusy(true,'语音合成') 结尾，拼接回后半段
$L=@($raw.TrimEnd("`r","`n") -split "`r?`n")
$last=$L[$L.Count-1]
if($last.Contains("setStudioBusy(true, '语音合成');")){
  $raw=($L[0..($L.Count-2)] -join $nl) + $nl + ($tail -join $nl) + $nl
  Write-Host 'OK rejoin tail'
} else { Write-Host "WARN last line: $last" }

# 4) 语音：armStop 武装行插到 setStudioBusy(true,'语音合成') 之后
$anchor="setStudioBusy(true, '语音合成');"
$n=([regex]::Matches($raw,[regex]::Escape($anchor))).Count
if($n -eq 1){
  $raw=$raw.Replace($anchor,$anchor+$nl+"  armStop(btn, () => stopVoice(), '生成语音');")
  Write-Host 'OK voice arm reinsert'
} else { Write-Host "MISS voice arm reinsert n=$n" }

# 5) 语音：停止后丢弃结果＋完成解除停止态（插在 const url = API + d.url... 之前）
$L=@($raw -split "`r?`n")
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('const url = API + d.url.replace')){ $i=$k; break } }
if($i -ge 0){
  $ind= if($L[$i] -match '^(\s+)'){$Matches[1]}else{''}
  $L=@($L[0..($i-1)]) + @($ind+'if (window.__voiceStopped) { window.__voiceStopped = false; return; }', ($ind+'disarmStop(btn);')) + @($L[$i..($L.Count-1)])
  $raw=$L -join $nl
  Write-Host "OK voice stop-check L$($i+1)"
} else { Write-Host 'MISS voice stop-check' }

# 6) voiceGo 绑定改 stopClick
$oldB='$(' + "'#voiceGo'" + ') && $(' + "'#voiceGo'" + ').addEventListener(' + "'click'" + ', renderVoice);'
$newB='$(' + "'#voiceGo'" + ') && $(' + "'#voiceGo'" + ').addEventListener(' + "'click'" + ', () => stopClick($(' + "'#voiceGo'" + '), renderVoice));'
$n=([regex]::Matches($raw,[regex]::Escape($oldB))).Count
if($n -eq 1){ $raw=$raw.Replace($oldB,$newB); Write-Host 'OK voiceGo bind' } else { Write-Host "MISS voiceGo bind n=$n" }

[IO.File]::WriteAllText($f,$raw,(New-Object System.Text.UTF8Encoding($false)))
# 7) 校验：确认 </script> 存在且脚本语法通过
$m=[regex]::Match($raw,'(?s)<script>(.*)</script>')
if($m.Success){ [IO.File]::WriteAllText("$env:TEMP\sc14.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false))); node --check "$env:TEMP\sc14.js"; Write-Host "node-check exit=$LASTEXITCODE" } else { Write-Host 'NO script tag!' }
Write-Host "lines=$((Get-Content $f).Count)"
git add ui/studio.html; git commit -m "修复：补回截断后半段＋帮助函数引号＋语音停止逻辑"; git push; git log --oneline -1