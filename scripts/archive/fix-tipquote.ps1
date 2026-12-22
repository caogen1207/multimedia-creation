$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")
$lines=@{
 'data-mode="t2i"'='          <button class="seg active" data-mode="t2i" data-tip="**文生图**&#10;- 只用文字描述生成图片&#10;- 不需要参考图">文生图</button>';
 'data-mode="i2i"'='          <button class="seg" data-mode="i2i" data-tip="**图生图**&#10;- 给参考图＋描述，照它重新生成一张新图（变体/换风格）&#10;- 变化幅度控制偏离：低≈贴近原图，高≈改动大">图生图</button>';
 'data-mode="multi"'='          <button class="seg" data-mode="multi" data-tip="**多图参考**&#10;- 多张参考图综合生成/编辑&#10;- 提示词里用 <image1> <image2> 指向各张图">多图参考</button>';
 'data-value="variation"'='                <div class="refmode-item" data-value="variation" data-tip="**变体 · 保留原图构图**&#10;把参考图当构图底子，保留布局重新渲染一张新图（换风格/出变体）。&#10;构图与主体位置基本不动。&#10;&#10;**推荐参数（B站实测）**&#10;- 变化幅度 0.3–0.5：贴近原图、保构图&#10;- 变化幅度 0.6–0.7：中等改动；大幅改动作易穿模，建议不超过 0.7&#10;- 变化幅度 0.8–0.9：≈重画&#10;- CFG：turbo 档 1.0 / quality 档 2.5（2.5 耗时约为 1.0 的 2.4 倍）">变体 · 保留原图构图</div>';
 'data-value="edit"'='                <div class="refmode-item" data-value="edit" data-tip="**编辑 · 按指令修改**&#10;按你写的改动指令修改原图。&#10;只动指定处，其余尽量保持原样。&#10;&#10;**推荐参数（B站实测）**&#10;- quality 档：步数 20 / CFG 2.5&#10;- 变化幅度：不适用（原生编辑固定 1.0）&#10;- 一致性 LoRA 中档强度：背景漂移误差约降 45%">编辑 · 按指令修改</div>'
}
$hit=@{}
for($i=0;$i -lt $L.Count;$i++){
  foreach($k in $lines.Keys){
    if(-not $hit[$k] -and $L[$i].Contains($k) -and $L[$i].Contains('data-tip="')){
      # 图像编辑 seg 与 refmode edit 都含 data-mode/data-value 区分：seg 用 <button，refmode 用 <div
      if($k -eq 'data-value="edit"' -and $L[$i].Contains('<button')){ continue }
      if($k -eq 'data-mode="edit"' -and -not $hit['data-mode="edit"']){ }
      $L[$i]=$lines[$k]; $hit[$k]=1; Write-Host "OK rebuild $($k) L$($i+1)"
    }
  }
}
# 图像编辑 seg 单独处理（上面循环里 data-mode="edit" 键）
for($i=0;$i -lt $L.Count;$i++){
  if($L[$i].Contains('data-mode="edit"') -and $L[$i].Contains('<button') -and -not $hit['data-mode="edit"']){
    $L[$i]='          <button class="seg" data-mode="edit" data-tip="**图像编辑**&#10;- 给图＋改动指令&#10;- 只改指定处，其余保持原样&#10;- 说清改什么、保留什么效果最好">图像编辑</button>'
    $hit['data-mode="edit"']=1; Write-Host "OK rebuild seg edit L$($i+1)"
  }
}
foreach($k in $lines.Keys){ if(-not $hit[$k]){ Write-Host "MISS $k" } }
if(-not $hit['data-mode="edit"']){ Write-Host 'MISS seg edit' }
[IO.File]::WriteAllText($f,($L -join $nl),(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match([IO.File]::ReadAllText($f),'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc9.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc9.js"; Write-Host "node-check exit=$LASTEXITCODE"
$c=Get-Content $f
Write-Host '===== 重建后 seg 区 ====='
for($i=381;$i -le 387;$i++){ "{0}: {1}" -f ($i+1),$c[$i].Substring(0,[Math]::Min(110,$c[$i].Length)) }
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines2=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines2.Count;$i++){ if($lines2[$i].StartsWith('- **2026-12-19** · A4 组加半尺寸')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · 修复：markdown 替换丢了六个 data-tip 的闭合引号致整页结构错乱；整行重建六条提示，属性内换行改用 &#10; 实体避免多行属性。'
  $new=@($lines2[0..($idx-1)]) + $entry + @($lines2[$idx..($lines2.Count-1)])
  [IO.File]::WriteAllLines($a,$new,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add ui/studio.html AGENT.md; git commit -m "修复：重建六条提示属性闭合引号（&#10 换行）"; git push; git log --oneline -1