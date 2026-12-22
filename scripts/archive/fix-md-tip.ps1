$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw=[IO.File]::ReadAllText($f)
$nl= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
$L=@($raw -split "`r?`n")
# 1) CSS：悬浮框 markdown 样式
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('.hover-tip[hidden]{display:none}')){ $i=$k; break } }
if($i -ge 0){
  $css=@(
  '.hover-tip .tt-h{font-weight:700;color:#fff;margin:2px 0 4px}',
  '.hover-tip .tt-ul{margin:4px 0;padding-left:16px}',
  '.hover-tip .tt-li{margin:2px 0}',
  '.hover-tip .tt-gap{height:6px}'
  )
  $L=@($L[0..$i]) + $css + @($L[($i+1)..($L.Count-1)]); Write-Host "OK css L$($i+1)"
} else { Write-Host 'MISS css' }
# 2) mdToHtml 渲染器
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('function addBind(el, fn){')){ $i=$k; break } }
$fn=@'
function mdToHtml(s){
  const esc = t => t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const lines = String(s).split('\n');
  let html = '', inUl = false;
  for (const ln of lines) {
    const t = ln.trimEnd();
    if (!t.trim()) { if (inUl) { html += '</ul>'; inUl = false; } html += '<div class="tt-gap"></div>'; continue; }
    if (t.indexOf('**') === 0 && t.length > 4 && t.slice(-2) === '**') { if (inUl) { html += '</ul>'; inUl = false; } html += '<div class="tt-h">' + esc(t.slice(2, -2)) + '</div>'; continue; }
    if (t.indexOf('- ') === 0) { if (!inUl) { html += '<ul class="tt-ul">'; inUl = true; } html += '<li class="tt-li">' + esc(t.slice(2)) + '</li>'; continue; }
    if (inUl) { html += '</ul>'; inUl = false; }
    html += '<div>' + esc(t) + '</div>';
  }
  if (inUl) html += '</ul>';
  return html;
}
'@
$fn=@($fn -split "`n" | ForEach-Object { $_.TrimEnd("`r") })
if($i -ge 0){ $L=@($L[0..$i]) + $fn + @($L[$i..($L.Count-1)]); Write-Host "OK fn L$($i+1)" } else { Write-Host 'MISS fn' }
# 3) 渲染改 innerHTML
$raw2=($L -join $nl)
if($raw2.Contains('tip.textContent = text;')){ $raw2=$raw2.Replace('tip.textContent = text;','tip.innerHTML = mdToHtml(text);'); Write-Host 'OK render' } else { Write-Host 'MISS render' }
# 4) 六个提示改 markdown 源码
function TrimE($s){ return ($s -split "`n" | ForEach-Object { $_.TrimEnd("`r") }) -join "`n" }
$t2i=TrimE @'
**文生图**
- 只用文字描述生成图片
- 不需要参考图
'@
$ii2=TrimE @'
**图生图**
- 给参考图＋描述，照它重新生成一张新图（变体/换风格）
- 变化幅度控制偏离：低≈贴近原图，高≈改动大
'@
$tEdit=TrimE @'
**图像编辑**
- 给图＋改动指令
- 只改指定处，其余保持原样
- 说清改什么、保留什么效果最好
'@
$tMulti=TrimE @'
**多图参考**
- 多张参考图综合生成/编辑
- 提示词里用 <image1> <image2> 指向各张图
'@
$tVar=TrimE @'
**变体 · 保留原图构图**
把参考图当构图底子，保留布局重新渲染一张新图（换风格/出变体）。
构图与主体位置基本不动。

**推荐参数（B站实测）**
- 变化幅度 0.3–0.5：贴近原图、保构图
- 变化幅度 0.6–0.7：中等改动；大幅改动作易穿模，建议不超过 0.7
- 变化幅度 0.8–0.9：≈重画
- CFG：turbo 档 1.0 / quality 档 2.5（2.5 耗时约为 1.0 的 2.4 倍）
'@
$tRefEdit=TrimE @'
**编辑 · 按指令修改**
按你写的改动指令修改原图。
只动指定处，其余尽量保持原样。

**推荐参数（B站实测）**
- quality 档：步数 20 / CFG 2.5
- 变化幅度：不适用（原生编辑固定 1.0）
- 一致性 LoRA 中档强度：背景漂移误差约降 45%
'@
$pairs=@(
 @('data-mode="t2i" data-tip="[\s\S]*?">','data-mode="t2i" data-tip="'+$t2i+'">'),
 @('data-mode="i2i" data-tip="[\s\S]*?">','data-mode="i2i" data-tip="'+$ii2+'">'),
 @('data-mode="edit" data-tip="[\s\S]*?">','data-mode="edit" data-tip="'+$tEdit+'">'),
 @('data-mode="multi" data-tip="[\s\S]*?">','data-mode="multi" data-tip="'+$tMulti+'">'),
 @('data-value="variation" data-tip="[\s\S]*?">','data-value="variation" data-tip="'+$tVar+'">'),
 @('data-value="edit" data-tip="[\s\S]*?">','data-value="edit" data-tip="'+$tRefEdit+'">')
)
foreach($p in $pairs){ $n=[regex]::Matches($raw2,$p[0]).Count; if($n -ge 1){ $raw2=[regex]::Replace($raw2,$p[0],$p[1]); Write-Host "OK tip $($n)" } else { Write-Host "MISS tip $($p[0].Substring(0,20))" } }
[IO.File]::WriteAllText($f,$raw2,(New-Object System.Text.UTF8Encoding($false)))
$m=[regex]::Match([IO.File]::ReadAllText($f),'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc7.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc7.js"; Write-Host "node-check exit=$LASTEXITCODE"
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines.Count;$i++){ if($lines[$i].StartsWith('- **2026-12-19** · 常用尺寸加半尺寸档')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · 悬浮框 markdown 排版：新增 mdToHtml 渲染器（**标题**/－列表/空行分段），tip 改 innerHTML 渲染；六个 data-tip 改 markdown 源码；新增 .tt-h/.tt-ul/.tt-li/.tt-gap 样式。'
  $new=@($lines[0..($idx-1)]) + $entry + @($lines[$idx..($lines.Count-1)])
  [IO.File]::WriteAllLines($a,$new,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add ui/studio.html AGENT.md; git commit -m "悬浮框改 markdown 排版渲染"; git push; git log --oneline -1