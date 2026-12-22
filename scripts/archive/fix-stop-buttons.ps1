$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")

# 1) 互斥锁不禁用已武装的停止按钮
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Trim() -eq 'if(btn) btn.disabled = busy;'){ $i=$k; break } }
if($i -ge 0){ $L[$i]=$L[$i].Replace('if(btn) btn.disabled = busy;','if(btn) btn.disabled = busy && btn.dataset.stop !== ' + "'1';"); Write-Host "OK busy L$($i+1)" } else { Write-Host 'MISS busy' }

# 2) transferAutoGen 改为不自动生图
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('function transferAutoGen(){')){ $i=$k; break } }
$j=-1; for($k=$i;$k -lt $L.Count;$k++){ if($L[$k].Trim() -eq '}'){ $j=$k; break } }
if($i -ge 0 -and $j -gt $i){
  $block=@(
    '  function transferAutoGen(){',
    '    if(!window.pendingSyncFile) return;',
    "    const goBtn=document.getElementById('imgGo'); if(goBtn){ goBtn.disabled=false; goBtn.title=''; }",
    '  }'
  )
  $L=@($L[0..($i-1)]) + $block + @($L[($j+1)..($L.Count-1)])
  Write-Host "OK transferAutoGen L$($i+1)-$($j+1)"
} else { Write-Host 'MISS transferAutoGen' }

# 3) 跳转后按钮直接可用（不自动生图）
for($k=0;$k -lt $L.Count;$k++){
  if($L[$k].Contains("goBtn.disabled=true; goBtn.title='手动修改任意参数后自动开始生图';")){
    $L[$k]=$L[$k].Replace("goBtn.disabled=true; goBtn.title='手动修改任意参数后自动开始生图';","goBtn.disabled=false; goBtn.title='';")
    Write-Host "OK goBtn L$($k+1)"; break
  }
}

# 4) 帮助函数＋四个停止函数：插在 setStudioBusy 结束后
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('function setStudioBusy(busy, label){')){ for($m=$k;$m -lt $L.Count;$m++){ if($L[$m].Trim() -eq '}'){ $i=$m; break } } break } }
if($i -ge 0){
  $block=@(
'',
'/* 停止按钮：生成中按钮变「停止」，点击停止 */',
'window.__stopFns = {};',
"function armStop(btn, fn, label){ if(!btn) return; btn.dataset.origLabel = label || btn.dataset.origLabel || btn.textContent; btn.dataset.stop='1'; btn.disabled=false; btn.textContent='停止'; if(fn) window.__stopFns[btn.id]=fn; }",
"function disarmStop(btn){ if(!btn) return; btn.dataset.stop=''; if(btn.dataset.origLabel) btn.textContent=btn.dataset.origLabel; delete window.__stopFns[btn.id]; }",
"function stopClick(btn, fallback){ if(!btn) return; if(btn.dataset.stop==='1' && typeof window.__stopFns[btn.id]==='function'){ try{ window.__stopFns[btn.id](); }catch(e){} } else if(typeof fallback==='function') fallback(); }",
'function stopImage(ids){',
'  clearInterval(imgPoll);',
"  for (const id of (ids||[])) { try { api('action', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ action:'cancel', id }) }); } catch {} }",
"  const btn=$('#imgGo');",
'  setStudioBusy(false);',
"  if(btn){ btn.dataset.selfRunning=''; disarmStop(btn); btn.disabled=false; btn.textContent='生成图像'; }",
"  const bx=$('#imgStepsBox'); if(bx){ bx.hidden=true; bx.innerHTML=''; }",
'}',
'function stopVideo(){',
'  clearInterval(pollTimer);',
"  const btn=$('#vidGo');",
'  setStudioBusy(false);',
"  if(btn){ btn.dataset.selfRunning=''; disarmStop(btn); btn.disabled=false; btn.textContent='生成视频'; }",
'}',
'function stopMusic(){',
'  clearInterval(musPoll);',
"  const btn=$('#musGo');",
'  setStudioBusy(false);',
"  if(btn){ disarmStop(btn); btn.disabled=false; btn.textContent='生成音乐'; }",
"  const ph=$('#musPlaceholder'); if(ph) ph.textContent='已停止';",
'}',
'function stopVoice(){',
'  window.__voiceStopped = true;',
"  const btn=$('#voiceGo');",
'  setStudioBusy(false);',
"  if(btn){ disarmStop(btn); btn.disabled=false; btn.textContent='生成语音'; }",
"  const ph=$('#voicePlaceholder'); if(ph) ph.textContent='已停止';",
'}'
  )
  $L=@($L[0..$i]) + $block + @($L[($i+1)..($L.Count-1)])
  Write-Host "OK helpers after L$($i+1)"
} else { Write-Host 'MISS helpers' }

$raw=$L -join $nl

# 5) 各面板提交成功后武装停止按钮
$pairs=@(
  @('    pollImage(ids);', "    armStop(btn, () => stopImage(ids), '生成图像');"+$nl+'    pollImage(ids);'),
  @('    pollJob(r.id);', "    armStop(btn, () => stopVideo(), '生成视频');"+$nl+'    pollJob(r.id);'),
  @('    pollMusic(d.id);', "    armStop(btn, () => stopMusic(), '生成音乐');"+$nl+'    pollMusic(d.id);')
)
foreach($p in $pairs){
  $n=([regex]::Matches($raw,[regex]::Escape($p[0]))).Count
  if($n -eq 1){ $raw=$raw.Replace($p[0],$p[1]); Write-Host "OK arm $($p[0].Trim())" } else { Write-Host "MISS arm $($p[0].Trim()) n=$n" }
}

# 6) 语音：按钮可点＋武装＋停止后丢弃结果＋完成/失败复位
$n=([regex]::Matches($raw,[regex]::Escape("  setStudioBusy(true, '语音合成');"))).Count
if($n -eq 1){
  $raw=$raw.Replace("  setStudioBusy(true, '语音合成');","  setStudioBusy(true, '语音合成');"+$nl+"  armStop(btn, () => stopVoice(), '生成语音');")
  Write-Host 'OK voice arm'
} else { Write-Host "MISS voice arm n=$n" }
# 语音按钮提交期间可点（停止用）：voice 的 btn.disabled = true 在 setStudioBusy(true,'语音合成') 前一行
$i=$raw.IndexOf("  armStop(btn, () => stopVoice(), '生成语音');")
$pre=$raw.Substring(0,$i)
$li=$pre.LastIndexOf("btn.disabled = true;")
if($li -ge 0){ $raw=$pre.Substring(0,$li)+'btn.disabled = false;'+$pre.Substring($li+"btn.disabled = true;".Length); Write-Host 'OK voice disabled' } else { Write-Host 'MISS voice disabled' }
$n=([regex]::Matches($raw,[regex]::Escape("    const url = API + d.url.replace(/^\//, '');"))).Count
if($n -ge 1){
  $raw=$raw.Replace("    const url = API + d.url.replace(/^\//, '');","    if (window.__voiceStopped) { window.__voiceStopped = false; return; }"+$nl+"    disarmStop(btn);"+$nl+"    const url = API + d.url.replace(/^\//, '');")
  Write-Host 'OK voice stop-check'
} else { Write-Host "MISS voice stop-check n=$n" }

# 7) 图像 settle 复位时解除停止态
$n=([regex]::Matches($raw,[regex]::Escape("    if (btn) { btn.disabled = false; btn.textContent = '生成图像'; }"))).Count
if($n -eq 1){ $raw=$raw.Replace("    if (btn) { btn.disabled = false; btn.textContent = '生成图像'; }","    disarmStop(btn);"+$nl+"    if (btn) { btn.disabled = false; btn.textContent = '生成图像'; }"); Write-Host 'OK settle disarm' } else { Write-Host "MISS settle disarm n=$n" }

# 8) 视频轮询各复位点解除停止态；渲染中文字不覆盖停止
$n=([regex]::Matches($raw,[regex]::Escape('if(btn) btn.dataset.selfRunning = '';'))).Count
$raw=$raw.Replace('if(btn) btn.dataset.selfRunning = '';','if(btn) btn.dataset.selfRunning = ''''; disarmStop(btn);'.Replace("''''","'")); Write-Host "OK video disarm x$n"
$n=([regex]::Matches($raw,[regex]::Escape("btn.textContent = '渲染中 ' + s.elapsed_seconds + 's';"))).Count
if($n -eq 1){ $raw=$raw.Replace("btn.textContent = '渲染中 ' + s.elapsed_seconds + 's';","if (btn.dataset.stop !== '1') btn.textContent = '渲染中 ' + s.elapsed_seconds + 's';"); Write-Host 'OK video text guard' } else { Write-Host "MISS video text guard n=$n" }

# 9) 音乐完成复位解除停止态
$n=([regex]::Matches($raw,[regex]::Escape("if (btn) { btn.disabled = false; btn.textContent = '生成音乐'; }"))).Count
$raw=$raw.Replace("if (btn) { btn.disabled = false; btn.textContent = '生成音乐'; }","if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; }"); Write-Host "OK music disarm x$n"

# 10) 四个按钮点击绑定改为 stopClick
$bind=@(
  @('if (goVideo) goVideo.addEventListener(''click'', renderVideo);','if (goVideo) goVideo.addEventListener(''click'', () => stopClick(goVideo, renderVideo));'),
  @("$('#musGo') && $('#musGo').addEventListener('click', renderMusic);","$('#musGo') && $('#musGo').addEventListener('click', () => stopClick($('#musGo'), renderMusic));"),
  @("$('#voiceGo') && $('#voiceGo').addEventListener('click', renderVoice);","$('#voiceGo') && $('#voiceGo').addEventListener('click', () => stopClick($('#voiceGo'), renderVoice);")
)
foreach($p in $bind){
  $n=([regex]::Matches($raw,[regex]::Escape($p[0]))).Count
  if($n -eq 1){ $raw=$raw.Replace($p[0],$p[1]); Write-Host "OK bind $($p[0].Substring(0,[Math]::Min(30,$p[0].Length)))" } else { Write-Host "MISS bind n=$n : $($p[0].Substring(0,[Math]::Min(60,$p[0].Length)))" }
}
# imgGo 绑定（形式未知，试两种）
$c1="$('#imgGo').addEventListener('click', renderImage);"
$c2="$('#imgGo') && $('#imgGo').addEventListener('click', renderImage);"
$c3="$('#imgGo').addEventListener('click', () => renderImage());"
$done=$false
foreach($c in @($c1,$c2,$c3)){
  $n=([regex]::Matches($raw,[regex]::Escape($c))).Count
  if($n -ge 1){
    $rep=$c.Replace('renderImage',"() => stopClick('#imgGo', renderImage)")
    $raw=$raw.Replace($c,$rep); Write-Host "OK bind imgGo via $c"; $done=$true; break
  }
}
if(-not $done){
  Write-Host 'MISS imgGo bind, showing candidates:'
  Select-String -InputObject $raw -Pattern 'renderImage' -AllMatches | Out-Null
  ($raw -split "`n") | Where-Object { $_.Contains('renderImage') -and $_.Contains('addEventListener') } | ForEach-Object { Write-Host $_.Trim() }
}

[IO.File]::WriteAllText($f,$raw,(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match($raw,'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc12.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc12.js"; Write-Host "node-check exit=$LASTEXITCODE"