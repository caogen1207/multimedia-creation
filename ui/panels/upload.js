renderImgDrop();

// 图片子请求带不了鉴权 header 会碎图，统一用 fetch(带凭证)+blob 转 object URL
(function(){
  const layer = document.getElementById('imgMaskLayer');
  const canvas = document.getElementById('imgMaskCanvas');
  const base = document.getElementById('imgMaskBase');
  const toggle = document.getElementById('imgMaskToggle');
  const loadBtn = document.getElementById('imgMaskLoad');
  const clearBtn = document.getElementById('imgMaskClear');
  if (!layer || !canvas || !base || !toggle) return;
  const ctx = canvas.getContext('2d');
  let painting = false, hasPaint = false, brush = 28;

  function sizeCanvas(){
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width));
    canvas.height = Math.max(1, Math.round(r.height));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = brush; ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff';
  }
  function open(on){
    if (!on) { layer.hidden = true; return; }
    layer.hidden = false;
    if (!canvas.width) requestAnimationFrame(sizeCanvas);
  }
  function clearPaint(){
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasPaint = false;
  }
  async function loadReference(){
    if (!imgRefId) { alert('请先在左侧选择一张参考图，再点「铺参考图」。'); return; }
    base.src = await loadImgBlobUrl(refImageUrl(imgRefId));
    clearPaint();
    toggle.classList.add('active');
  }
  function pos(e){
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function stroke(p){
    ctx.beginPath();
    ctx.arc(p.x, p.y, brush / 2, 0, Math.PI * 2);
    ctx.fill();
    hasPaint = true;
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    painting = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    stroke(pos(e));
  });
  canvas.addEventListener('pointermove', e => {
    if (!painting) return;
    const p = pos(e);
    ctx.beginPath();
    ctx.arc(p.x, p.y, brush / 2, 0, Math.PI * 2);
    ctx.fill();
  });
  function stop(){ painting = false; }
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  toggle.addEventListener('click', () => open(layer.hidden));
  if (loadBtn) loadBtn.addEventListener('click', loadReference);
  if (clearBtn) clearBtn.addEventListener('click', clearPaint);

  // 导出黑白蒙版 PNG：白=重绘区，黑=保留区（后端 mask 语义）
  function exportMask(){
    if (!hasPaint || !canvas.width) return null;
    const off = document.createElement('canvas');
    off.width = canvas.width; off.height = canvas.height;
    const c = off.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, off.width, off.height);
    c.drawImage(canvas, 0, 0);
    return new Promise(res => off.toBlob(res, 'image/png'));
  }
  window.imgMaskView = {
    get active(){ return !layer.hidden; },
    get hasPaint(){ return hasPaint; },
    get baseId(){ return imgRefId; },
    exportMask,
    // 参考图被删光时重置蒙版状态，避免提交时走蒙版分支报"需要原图"
    reset(){
      clearPaint();
      layer.hidden = true;
      if (toggle) toggle.classList.remove('active');
      try { base.removeAttribute('src'); } catch(e) {}
    }
  };
})();

const frameStore = { first: null, last: null };  // dataURL
let frameTarget = null;  // 当前选图落到哪个槽
const frameFile = $('#frameFile');

function renderFrameSlot(slot){
  const el = document.querySelector('.frame-slot[data-slot="' + slot + '"]');
  if(!el) return;
  if(frameStore[slot]){
    el.innerHTML = '<img src="' + frameStore[slot] + '" style="width:100%;height:100%;object-fit:cover;border-radius:6px">';
    const cropBtn = $(slot === 'first' ? '#cropFirst' : '#cropLast');
    if(cropBtn) cropBtn.style.display = '';
  } else {
    el.innerHTML = '<b>＋</b><span class="ph">' + (slot === 'first' ? '首帧' : '尾帧') + '</span>';
    const cropBtn = $(slot === 'first' ? '#cropFirst' : '#cropLast');
    if(cropBtn) cropBtn.style.display = 'none';
  }
}
if(frameFile) frameFile.addEventListener('change', async () => {
  const f = frameFile.files && frameFile.files[0];
  if(!f || !frameTarget) return;
  const dataUrl = await new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onload = () => res(rd.result);
    rd.onerror = rej;
    rd.readAsDataURL(f);
  });
  frameStore[frameTarget] = dataUrl;
  renderFrameSlot(frameTarget);
  frameFile.value = '';
});

function openCrop(slot){
  const src = frameStore[slot];
  if(!src){ alert('请先为' + (slot === 'first' ? '首帧' : '尾帧') + '选一张图片'); return; }
  const img = new Image();
  img.onload = () => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px';
    const cv = document.createElement('canvas');
    const maxW = Math.min(img.width, 720), scale = maxW / img.width;
    cv.width = maxW; cv.height = Math.round(img.height * scale);
    cv.style.cssText = 'max-height:70vh;border:1px solid #555;cursor:crosshair;background:#000';
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const tip = document.createElement('div');
    tip.style.cssText = 'color:#ddd;font-size:12px';
    tip.textContent = '在画面上拖动框选保留区域，然后点击「确认裁剪」';
    const bar = document.createElement('div');
    bar.innerHTML = '<button id="cropOk" style="padding:7px 18px">确认裁剪</button> <button id="cropCancel" style="padding:7px 18px">取消</button>';
    overlay.appendChild(tip); overlay.appendChild(cv); overlay.appendChild(bar);
    document.body.appendChild(overlay);
    let drag = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [ (e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height ]; };
    cv.addEventListener('mousedown', e => { drag = pos(e); });
    cv.addEventListener('mousemove', e => {
      if(!drag) return;
      const p = pos(e);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      ctx.strokeStyle = '#4f7cff'; ctx.lineWidth = 2;
      ctx.strokeRect(Math.min(drag[0],p[0]), Math.min(drag[1],p[1]), Math.abs(p[0]-drag[0]), Math.abs(p[1]-drag[1]));
    });
    cv.addEventListener('mouseup', e => {
      if(!drag) return;
      const p = pos(e);
      drag.end = p;
    });
    bar.querySelector('#cropCancel').onclick = () => overlay.remove();
    bar.querySelector('#cropOk').onclick = () => {
      if(drag && drag.end){
        const x = Math.min(drag[0],drag.end[0]) / scale, y = Math.min(drag[1],drag.end[1]) / scale;
        const w = Math.abs(drag.end[0]-drag[0]) / scale, h = Math.abs(drag.end[1]-drag[1]) / scale;
        if(w > 16 && h > 16){
          const oc = document.createElement('canvas');
          oc.width = Math.round(w); oc.height = Math.round(h);
          oc.getContext('2d').drawImage(img, x, y, w, h, 0, 0, oc.width, oc.height);
          frameStore[slot] = oc.toDataURL('image/png');
          renderFrameSlot(slot);
        }
      }
      overlay.remove();
    };
  };
  img.src = src;
}