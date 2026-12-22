function stopVoice(){
  window.__voiceStopped = true;
  const btn=$('#voiceGo');
  setStudioBusy(false);
  if(btn){ disarmStop(btn); btn.disabled=false; btn.textContent='生成语音'; }
  const ph=$('#voicePlaceholder'); if(ph) ph.textContent='已停止';
}
async function renderVoice(){
  const btn = $('#voiceGo');
  if (!btn) return;
  if (studioBusy) { alert('已有任务正在使用引擎，请等它结束再提交。'); return; }
  const text = ($('#voiceText').value || '').trim();
  if (!text) { alert('请填写要朗读的文字'); return; }
  const voice = $('#voiceVoice').value || 'zh-CN-XiaoxiaoNeural';
  const rateRaw = +$('#voiceRate').value;
  const rate = (rateRaw > 0 ? '+' : '') + rateRaw + '%';

  const audio = $('#voiceAudio');
  audio.pause();
  audio.removeAttribute('src');
  $('#voicePlaceholder').textContent = '生成中…';
  $('#voiceInfoDetail').textContent = '提交中';
  $('#voiceInfoSize').textContent = '';
  $('#voiceFoot').textContent = '';

  btn.disabled = false;
  btn.textContent = '生成中…';
  setStudioBusy(true, '语音合成');
  armStop(btn, () => stopVoice(), '生成语音');
  try {
    const d = await api('studio-voice', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({ text, voice, rate })
    });
    if (window.__voiceStopped) { window.__voiceStopped = false; return; }     disarmStop(btn);
    const url = API + d.url.replace(/^\//, '');
    audio.src = url;
    audio.load();
    $('#voicePlaceholder').textContent = '';
    $('#voiceInfoDetail').textContent = '完成 · ' + (d.voice || voice);
    $('#voiceInfoSize').textContent = d.size_bytes ? (d.size_bytes / 1024).toFixed(1) + ' KB' : '';
    $('#voiceFoot').textContent = '生成成功，点播放器试听';
    try { localStorage.setItem('studio:lastVoice', JSON.stringify({id: d.id, url})); } catch {}
  } catch (e) {
    $('#voicePlaceholder').textContent = '生成失败：' + e.message;
    $('#voiceInfoDetail').textContent = '失败';
    $('#voiceFoot').textContent = e.message;
    alert('语音生成失败：' + e.message);
  } finally {
    setStudioBusy(false);
    btn.disabled = false;
    btn.textContent = '生成语音';
    disarmStop(btn);
  }
}
$('#voiceGo') && $('#voiceGo').addEventListener('click', () => stopClick($('#voiceGo'), renderVoice));
// 语速滑杆显示：paint() 会写数字，这里补上 % 号
const voiceRateEl = $('#voiceRate');
if (voiceRateEl) voiceRateEl.addEventListener('input', () => {
  const v = +voiceRateEl.value;
  const out = voiceRateEl.parentElement.querySelector('.val');
  if (out) out.textContent = (v > 0 ? '+' : '') + v + '%';
});
