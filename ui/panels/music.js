function stopMusic(){
  clearInterval(musPoll);
  const btn=$('#musGo');
  setStudioBusy(false);
  if(btn){ disarmStop(btn); btn.disabled=false; btn.textContent='生成音乐'; }
  const ph=$('#musPlaceholder'); if(ph) ph.textContent='已停止';
}
$('#musSeedBtn') && $('#musSeedBtn').addEventListener('click', () => {
  $('#musSeed').value = Math.floor(Math.random() * 2147483647);
});

async function renderMusic(){
  const btn = $('#musGo');
  if (!btn) return;
  if (studioBusy) { alert('已有任务正在使用引擎，请等它结束再提交。'); return; }
  const style = ($('#musStyle').value || '').trim();
  const lyrics = ($('#musLyrics').value || '').trim();
  if (!style && !lyrics) { alert('请填写风格描述或歌词'); return; }
  const duration = +$('#musDur').value;
  const seed = Math.max(0, parseInt($('#musSeed').value, 10) || 1);

  const audio = $('#musAudio');
  audio.pause();
  audio.removeAttribute('src');
  $('#musPlaceholder').textContent = '生成中…';
  $('#musInfoDetail').textContent = '提交中';
  $('#musInfoSize').textContent = '';

  btn.disabled = true;
  btn.textContent = '提交中…';
  setStudioBusy(true, '音乐生成');
  try {
    const r = await fetch(MUS_API + 'generate', {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({style, lyrics, duration, seed})
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
    btn.textContent = '生成中…';
    armStop(btn, () => stopMusic(), '生成音乐');
    pollMusic(d.id);
  } catch (e) {
    setStudioBusy(false);
    btn.disabled = false; btn.textContent = '生成音乐';
    $('#musPlaceholder').textContent = '提交失败：' + e.message;
    alert('提交失败（音乐服务需先启动）：' + e.message);
  }
}

function pollMusic(id){
  clearInterval(musPoll);
  const btn = $('#musGo');
  let ticks = 0;
  musPoll = setInterval(async () => {
    ticks++;
    try {
      const r = await fetch(MUS_API + 'job?id=' + encodeURIComponent(id));
      const s = await r.json();
      if (s.status === 'complete' && s.audio_url) {
        clearInterval(musPoll);
        setStudioBusy(false);
        if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; }
        $('#musPlaceholder').textContent = '';
        const url = MUS_API + s.audio_url.replace(/^\//, '');
        $('#musAudio').src = url;
        $('#musAudio').load();
        $('#musInfoDetail').textContent = '完成 · 用时 ' + (s.elapsed_seconds || '?') + 's';
        $('#musInfoSize').textContent = s.size_bytes ? (s.size_bytes / 1048576).toFixed(1) + ' MB' : '';
        try { localStorage.setItem('studio:lastMusic', JSON.stringify({id, url})); } catch {}
      } else if (s.status === 'failed') {
        clearInterval(musPoll);
        setStudioBusy(false);
        if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; }
        $('#musPlaceholder').textContent = '生成失败：' + (s.error || '未知错误');
        $('#musInfoDetail').textContent = '失败';
      } else if (btn) {
        if (btn && btn.dataset.stop !== '1') btn.textContent = '生成中 ' + (s.elapsed_seconds || ticks) + 's';
        $('#musInfoDetail').textContent = s.phase || '生成中';
      }
      if (ticks > 1200) { clearInterval(musPoll); setStudioBusy(false); if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; } }
    } catch (e) {
      if (ticks > 30) { clearInterval(musPoll); setStudioBusy(false); if (btn) { disarmStop(btn); btn.disabled = false; btn.textContent = '生成音乐'; } $('#musInfoDetail').textContent = '连接失败'; }
    }
  }, 2000);
}
$('#musGo') && $('#musGo').addEventListener('click', () => stopClick($('#musGo'), renderMusic));
