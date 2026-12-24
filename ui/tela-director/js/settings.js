'use strict';
/* ================= 设置弹窗 ================= */
const MODELS = [
  ['MiniMax-H3_Singularity_ref2va_Pruned_v1.3_int8', '8.2G', 'ok'],
  ['MiniMax-H3_Singularity_ref2va_Pruned_v1.3_int4', '4.6G', 'ok'],
  ['WAN2.1 VAE 编码 (16bit)', '254M', 'ok'],
  ['WAN2.1 VAE 解码 (8bit·适配TELA)', '254M', 'ok'],
  ['Qwen3-VL-4B-Q8 (AI导演本地LLM)', '4.3G', 'miss'],
  ['二采加速 LoRA', '180M', 'miss'],
];
function renderModels(){
  const box = $('modelList');
  box.innerHTML = '';
  MODELS.forEach(m => {
    const d = document.createElement('div');
    d.className = 'mrow';
    d.innerHTML = '<span class="nm">' + m[0] + '</span><span class="sz">' + m[1] +
      '</span><span class="stt ' + m[2] + '">' + (m[2] === 'ok' ? '已就绪' : '缺失') +
      '</span><button class="btn">' + (m[2] === 'ok' ? '定位' : '下载') + '</button>';
    d.querySelector('button').onclick = () => {
      if(m[2] === 'miss'){ m[2] = 'ok'; renderModels(); toast('开始下载 ' + m[0]); }
      else toast('已定位文件');
    };
    box.appendChild(d);
  });
}
renderModels();

const _setBtn = document.querySelector('[data-act="settings"]'); if(_setBtn) _setBtn.onclick = () => $('modal').classList.add('show');
$('modalX').onclick = () => $('modal').classList.remove('show');
$('modal').onclick = e => { if(e.target === $('modal')) $('modal').classList.remove('show'); };
$('btnDownloadAll').onclick = () => { MODELS.forEach(m => m[2] = 'ok'); renderModels(); toast('已一键下载全部缺失模型（演示）'); };
$('btnPickDir').onclick = () => toast('选择 ComfyUI 模型目录（演示）');
$('btnFillParams').onclick = () => toast('已自动填好采样器/步数/CFG（演示）');
const _logBtn = document.querySelector('[data-act="log"]'); if(_logBtn) _logBtn.onclick = () => toast('日志：tela-server 运行于 127.0.0.1:8765');
