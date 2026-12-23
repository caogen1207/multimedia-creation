'use strict';
/* ================= 运行（本地模拟） ================= */
$('btnRun').onclick = async () => {
  if(S.running) return;
  $('btnRun').disabled = true;
  // T10：真正开始生成之前，先给空的首/尾帧图片占位符自动截取「前面紧邻视频」的最后一帧（只填空占位、不覆盖手动图）
  try {
    if(window.TelaSlots && typeof window.TelaSlots.fillEmptySlotsByRun === 'function'){
      const cap = await window.TelaSlots.fillEmptySlotsByRun();
      if(cap && (cap.captured || cap.blank || cap.failed)){
        const ps = [];
        if(cap.captured) ps.push('自动截取 ' + cap.captured + ' 个空占位符的末帧');
        if(cap.blank) ps.push(cap.blank + ' 个前面不是视频保持空');
        if(cap.failed) ps.push(cap.failed + ' 个截帧失败（file:// 画布限制或视频加载失败，保持空）');
        toast('首尾帧占位符：' + ps.join(' · '));
      }
    }
  } catch (e) { toast('首尾帧自动截帧出错：' + String((e && e.message) || e) + '（保持空占位继续演示运行）'); }
  S.running = true;
  $('runBadge').textContent = '运行中';
  $('runBadge').style.color = 'var(--amber)';
  $('runState').textContent = '运行中…';
  $('btnRun').disabled = true;
  $('overlay').classList.add('show');
  $('ovBar').style.width = '0%';
  $('ovLog').innerHTML = '';
  $('stageSteps').style.display = 'block';

  const steps = 6;
  let done = 0, prog = 0;
  const logLines = [
    '[tela] 加载 MiniMax-H3_Singularity_ref2va_Pruned_v1.3_int8.safetensors',
    '[tela] 32/50 blocks 3.8 s/it · -6 s',
    '[tela] 43/50 blocks 5.3 s/it · -6 s',
    '[tela] VAE decode (16bit enc / 8bit dec)',
    '[tela] 二采加速 LoRA 已挂载',
    '[tela] 输出 1920×1088 @ 24fps',
  ];
  const timer = setInterval(() => {
    prog += 2 + Math.random() * 3;
    if(prog > 100) prog = 100;
    $('ovBar').style.width = prog + '%';
    $('stageSteps').textContent = '步数：' + Math.min(steps, Math.floor(prog / 100 * steps)) + '/' + steps;
    if(done < logLines.length && prog >= (done + 1) * 100 / logLines.length){
      const l = document.createElement('div');
      l.textContent = logLines[done];
      $('ovLog').appendChild(l);
      $('ovLog').scrollTop = 1e9;
      done++;
    }
    if(prog >= 100){
      clearInterval(timer);
      S.running = false;
      $('overlay').classList.remove('show');
      $('btnRun').disabled = false;
      $('runBadge').textContent = '空闲';
      $('runBadge').style.color = '';
      $('runState').textContent = '完成 · ' + (S.pass === 2 ? '二采' : '一采');
      // 结果放进监视器
      const url = placeholder(640, 360, '#123a2a', '生成结果');
      const st = $('stage');
      st.querySelectorAll('img,video,audio').forEach(n => n.remove());
      $('stagePh').style.display = 'none';
      $('stageMeta').style.display = 'block';
      $('stageSteps').textContent = '步数：6/6';
      const im = document.createElement('img');
      im.src = url;
      st.appendChild(im);
      // 若当前段未生成，则补上
      const c = selectedClip();
      if(c && !c.gen){
        c.versions = [url];
        c.cur = 0;
        c.gen = true;
        renderClips();
        updateInfo();
      }
      toast('生成完成（演示占位，真实出片需连接本地后端）');
    }
  }, 120);
};
/* D2②：导出单真实过滤停用片段（derived from S：gen && !disabled）；
   注意导出演算仍是本地演示 toast（没有后端/文件产出），过滤逻辑真实生效在 buildExportPlan/S.lastExportPlan */
function buildExportPlan(){
  const list = S.clips.concat(S.clips2).filter(c => c.gen && !c.disabled);
  return list.map((c, i) => ({
    order: i + 1, clipId: c.id, track: S.clips.indexOf(c) >= 0 ? 'v1' : 'v2',
    start: c.start, dur: c.dur, cur: c.cur, name: c.name || null,
  }));
}
window.buildExportPlan = buildExportPlan;
$('btnExport').onclick = () => {
  const c = selectedClip();
  if(!c) return toast('未选中片段');
  if(c.disabled) return toast('该片段已停用，不计入导出');
  S.lastExportPlan = buildExportPlan().filter(x => x.clipId === c.id);
  toast('导出当前段（演示）：' + c.dur.toFixed(1) + 's 已列入导出单');
};
$('btnExportAll').onclick = () => {
  const plan = buildExportPlan();
  S.lastExportPlan = plan;
  if(!plan.length) return toast('没有可导出的已生成片段（停用片段不计入导出）');
  toast('合并导出：' + plan.length + ' 段 · 净 ' + fmtDur(plan.reduce((s, x) => s + x.dur, 0)) + '（演示：已停用片段已过滤）');
};

/* v3：监视器顶行「覆写」图标钮——点击循环 覆盖→续接→首尾帧（原运行条上的「运行方式」下拉收进这里） */
const RUN_MODES = ['覆盖', '续接', '首尾帧'];
if(!S.runMode) S.runMode = 0;
$('btnMode').onclick = () => {
  S.runMode = (S.runMode + 1) % RUN_MODES.length;
  $('btnMode').title = '覆写（点击切换：' + RUN_MODES.join(' → ') + '）当前：' + RUN_MODES[S.runMode];
  $('btnMode').classList.toggle('on', S.runMode !== 0);
  toast('运行方式：' + RUN_MODES[S.runMode]);
};
