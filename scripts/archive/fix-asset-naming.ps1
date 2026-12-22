$f='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\lib\index.js'
$raw=[IO.File]::ReadAllText($f)
$L=@($raw -split "`r?`n")
# 1) stampName 函数
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('function dateName(ms)')){ $i=$k; break } }
$ind=if($L[$i] -match '^(\s+)'){$Matches[1]}else{''}
if($i -ge 0){
  $L=@($L[0..$i]) + @($ind + 'function stampName(ms) { const d = new Date(ms); return `${String(d.getFullYear()).slice(2)}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`; }') + @($L[($i+1)..($L.Count-1)])
  Write-Host "OK stampName L$($i+1)"
} else { Write-Host 'MISS stampName' }
# 2) readImageConfigMeta 参数化
for($k=0;$k -lt $L.Count;$k++){
  if($L[$k].Contains('async function readImageConfigMeta() {')){ $L[$k]=$L[$k].Replace('readImageConfigMeta() {','readImageConfigMeta(cfgFile) {'); Write-Host "OK sig L$($k+1)"; break }
}
for($k=0;$k -lt $L.Count;$k++){
  if($L[$k].Contains('"../config/图像_t2i.json"), "utf8"') -and $L[$k].Contains('readFile')){ $L[$k]=$L[$k].Replace('"../config/图像_t2i.json"','("../config/" + (cfgFile || "图像_t2i.json"))'); Write-Host "OK cfgfile L$($k+1)"; break }
}
# 3) applyAssetOverwrite 命名+侧车块
$i=-1; for($k=0;$k -lt $L.Count;$k++){ if($L[$k].Contains('const overwrite = String(job.overwrite_asset')){ $i=$k; break } }
$j=-1; for($k=$i;$k -lt $L.Count;$k++){ if($L[$k].Contains('try { existing = JSON.parse(await readFile(sidePath, "utf8")); } catch {}')){ $j=$k; break } }
$ind=if($L[$i] -match '^(\s+)'){$Matches[1]}else{''}
if($i -ge 0 -and $j -gt $i){
  $block=@(
  ($ind+'const overwrite = String(job.overwrite_asset || (job.request && job.request.overwrite_asset) || "");'),
  ($ind+'const isNew = !overwrite || overwrite.includes("..") || !/\.(png|jpg|jpeg|webp)$/i.test(overwrite);'),
  ($ind+'let target = isNew ? "" : overwrite;'),
  ($ind+'if (isNew) {'),
  ($ind+'	// 普通生成：时间戳命名 YYMMDD-HHMMSS，撞名加 -001'),
  ($ind+'	target = uniqueName(destDir, stampName(Date.now()), ".png") + ".png";'),
  ($ind+'} else {'),
  ($ind+'	// 资产库跳转：新图按源 json 短标题命名，撞名加 -001'),
  ($ind+'	const os = basename(overwrite, extname(overwrite));'),
  ($ind+'	let srcSide = "";'),
  ($ind+'	for (const cand of [join(destDir, os + ".json"), join(destDir, overwrite + ".json")]) { if (existsSync(cand)) { srcSide = cand; break; } }'),
  ($ind+'	let srcTitle = "";'),
  ($ind+'	try { srcTitle = String((JSON.parse(await readFile(srcSide, "utf8")) || {}).title || ""); } catch {}'),
  ($ind+'	const base = sanitizeName(srcTitle) || sanitizeName(makeTitle(String(job.prompt || (job.request && job.request.prompt) || ""))) || stampName(Date.now());'),
  ($ind+'	target = uniqueName(destDir, base, ".png") + ".png";'),
  ($ind+'}'),
  ($ind+'// 跨盘符（C:→D:）rename 会 EXDEV，改用复制+删除'),
  ($ind+'await copyFile(src, join(destDir, target));'),
  ($ind+'await rm(src, { force: true });'),
  ($ind+'const stem = basename(target, extname(target));'),
  ($ind+'// 侧车：普通生成=同名新 json；资产库跳转=源 json 改短标题名复用，不新建'),
  ($ind+'let sidePath = join(destDir, stem + ".json");'),
  ($ind+'if (!isNew) {'),
  ($ind+'	const os = basename(overwrite, extname(overwrite));'),
  ($ind+'	let srcSide = "";'),
  ($ind+'	for (const cand of [join(destDir, os + ".json"), join(destDir, overwrite + ".json")]) { if (existsSync(cand)) { srcSide = cand; break; } }'),
  ($ind+'	if (srcSide && srcSide !== sidePath) { try { await rename(srcSide, sidePath); } catch {} }'),
  ($ind+'	if (basename(overwrite) !== stem) await rm(join(destDir, overwrite), { force: true });'),
  ($ind+'} else if (!existsSync(sidePath)) {'),
  ($ind+'	const alt = join(destDir, target + ".json"); if (existsSync(alt)) sidePath = alt;'),
  ($ind+'}'),
  ($ind+'let existing = {};'),
  ($ind+'try { existing = JSON.parse(await readFile(sidePath, "utf8")); } catch {}')
  )
  $L=@($L[0..($i-1)]) + $block + @($L[($j+1)..($L.Count-1)])
  Write-Host "OK overwrite block L$($i+1)-$($j+1)"
} else { Write-Host "MISS overwrite block i=$i j=$j" }
# 4) 按模式读配置
for($k=0;$k -lt $L.Count;$k++){
  if($L[$k].Contains('const base = await readImageConfigMeta();')){
    $ind=if($L[$k] -match '^(\s+)'){$Matches[1]}else{''}
    $L[$k]=@($ind+'const segMode = String((job.meta && job.meta.imgSegMode) || (job.request && job.request.imgSegMode) || (job.imgSegMode) || "");',
    ($ind+'const cfgFile = { t2i: "图像_t2i.json", i2i: "图像_i2i.json", edit: "图像_edit.json", multi: "图像_multi.json" }[segMode] || "图像_t2i.json";'),
    ($ind+'const base = await readImageConfigMeta(cfgFile);'))
    Write-Host "OK cfgmode L$($k+1)"; break
  }
}
$nl3= if($raw.Contains("`r`n")){"`r`n"}else{"`n"}
[IO.File]::WriteAllText($f,($L -join $nl3),(New-Object System.Text.UTF8Encoding($false)))
node --check $f; Write-Host "node-check index exit=$LASTEXITCODE"
# 5) 前端 payload 加 imgSegMode
$g='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\ui\studio.html'
$raw2=[IO.File]::ReadAllText($g)
$nl2= if($raw2.Contains("`r`n")){"`r`n"}else{"`n"}
$old="    model: 'qwen-image-2.1'"+$nl2+"  };"
$new="    model: 'qwen-image-2.1',"+$nl2+"    imgSegMode: segMode"+$nl2+"  };"
$n=([regex]::Matches($raw2,[regex]::Escape($old))).Count
if($n -eq 1){ $raw2=$raw2.Replace($old,$new); [IO.File]::WriteAllText($g,$raw2,(New-Object System.Text.UTF8Encoding($false))); Write-Host 'OK payload' } else { Write-Host "MISS payload n=$n" }
$m=[regex]::Match([IO.File]::ReadAllText($g),'(?s)<script>(.*)</script>')
[IO.File]::WriteAllText("$env:TEMP\sc10.js",$m.Groups[1].Value,(New-Object System.Text.UTF8Encoding($false)))
node --check "$env:TEMP\sc10.js"; Write-Host "node-check studio exit=$LASTEXITCODE"
$a='D:\AI\deepseek\plugins\dsh-qwen-studio-custom\AGENT.md'
$lines=[IO.File]::ReadAllLines($a)
$idx=-1; for($i=0;$i -lt $lines.Count;$i++){ if($lines[$i].StartsWith('- **2026-12-19** · 修复：重建六条提示')){ $idx=$i; break } }
if($idx -ge 0){
  $entry='- **2026-12-19** · 资产命名重构：普通生成图片按 YYMMDD-HHMMSS 时间戳命名＋同名侧车 json；资产库跳转新图按源 json 短标题命名、源 json 改名复用不新建、参数改动覆盖回写、缺键按界面配置补全；侧车配置按四模式分别读取；撞名 -001 递增；前端 payload 加 imgSegMode。'
  $new2=@($lines[0..($idx-1)]) + $entry + @($lines[$idx..($lines.Count-1)])
  [IO.File]::WriteAllLines($a,$new2,(New-Object System.Text.UTF8Encoding($false)))
  Write-Host 'AGENT.md OK'
} else { Write-Host 'AGENT.md MISS' }
git add lib/index.js ui/studio.html AGENT.md; git commit -m "资产命名重构：时间戳/短标题命名＋跳转json改名回写"; git push; git log --oneline -1