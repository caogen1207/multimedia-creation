'use strict';
/* ================= 媒体架 ================= */
function renderRefs(){
  const g = $('refGrid');
  g.innerHTML = '';
  S.refs.forEach((r, idx) => {
    const d = document.createElement('div');
    d.className = 'card' + (r.sel ? ' sel' : '');
    d.innerHTML = '<img src="' + r.url + '"><span class="num">' + (idx + 1) +
      '</span><span class="tag">' + esc(r.name) + '</span><span class="del">&#10005;</span>';
    d.onclick = e => {
      if(e.target.classList.contains('del')){
        S.refs = S.refs.filter(x => x !== r);
      } else {
        r.sel = !r.sel;
      }
      renderRefs();
    };
    g.appendChild(d);
  });
  const add = document.createElement('div');
  add.className = 'addcard';
  add.innerHTML = '<span style="font-size:20px">＋</span><span>添加参考图</span>';
  add.onclick = () => pickFiles('ref');
  g.appendChild(add);
  $('refUse').textContent = S.refs.filter(r => r.sel).length;
}

/* v3：两维正交漏斗——顶行类型标签(S.cat：img/vid/aud/lora/style) × 左列状态(S.st：all/used/unused) × 名字检索(S.q) */
function isUsedAsset(a){ return S.clips.concat(S.clips2).some(c => c.srcId === a.id) || S.auds.some(x => x.srcId === a.id || x.url === a.url); } // M1：视频看 srcId 落段，音频 srcId/url 都认（真实清单资产）
function renderAll(){
  const g = $('allGrid');
  g.innerHTML = '';
  const q = (S.q || '').trim().toLowerCase();
  const cat = S.cat || 'all', st = S.st || 'all';
  const list = S.all.filter(a => {
    if(cat !== 'all' && a.kind !== cat) return false;
    if(st === 'used' && !isUsedAsset(a)) return false;
    if(st === 'unused' && isUsedAsset(a)) return false;
    if(q && String(a.name).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  if(!list.length){
    const tip = document.createElement('div');
    tip.style.cssText = 'grid-column:1/-1;color:var(--dim2);font-size:12px;padding:8px 2px';
    if(cat === 'lora' || cat === 'style'){
      tip.textContent = '还没有' + (cat === 'lora' ? ' LoRA 包' : '风格预设') + ' —— 挂载入口在「设置」里';
    } else {
      tip.textContent = S.all.length ? '没有符合当前「类型 × 状态」漏斗的素材（换个筛子试试）' : '媒体架还空着 —— 点下面「＋ 添加」导入素材';
    }
    g.appendChild(tip);
  }
  list.forEach(a => {
    const d = document.createElement('div');
    d.className = 'card' + (isUsedAsset(a) ? ' used' : ''); // P1：已排进时间轴的素材标"已添加"
    let inner;
    if(a.kind === 'vid') inner = '<video src="' + esc(a.url) + '" muted preload="metadata" playsinline></video>'; // M1：真实视频，metadata 足够出首帧；不自动播放
    else if(a.kind === 'aud') inner = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--dim)">&#127925;</div>';
    else inner = '<img src="' + esc(a.url) + '" loading="lazy" decoding="async" alt="' + esc(a.name || '') + '">'; // M1：真实图，lazy 防 126 张首屏卡顿
    d.innerHTML = inner + '<span class="tag">' + esc(a.name) + '</span><span class="added">已添加</span><span class="del">&#10005;</span>';
    d.draggable = true; // P17：素材卡可拖到时间轴（主轨或轨道2 空轨槽）自动落段
    d.ondragstart = e => {
      e.dataTransfer.setData('application/x-tela-asset', JSON.stringify({ id: a.id, kind: a.kind, name: a.name, url: a.url, dur: a.dur, rel: a.rel, subtype: a.subtype }));
      e.dataTransfer.effectAllowed = 'copy';
    };
    if(a.kind === 'vid'){
      const vd = d.querySelector('video');
      if(vd) vd.addEventListener('loadedmetadata', () => { // M1：清单没带时长的兜底——元素 metadata 回写 S.all 的 dur（供拖落用）
        if(!Number.isFinite(a.dur) && Number.isFinite(vd.duration) && vd.duration > 0){ a.dur = Math.round(vd.duration * 1000) / 1000; }
      }, { once: true });
    }
    d.onclick = e => {
      if(e.target.classList.contains('del')){
        S.all = S.all.filter(x => x !== a);
      } else {
        previewAsset(a);
      }
      renderAll();
    };
    g.appendChild(d);
  });
  const add = document.createElement('div');
  add.className = 'addcard';
  add.innerHTML = '<span style="font-size:20px">＋</span><span>添加</span>';
  add.onclick = () => { // 顶行标签停在 LoRA/风格 时，「＋」是挂载入口而不是导文件
    if(S.cat === 'lora' || S.cat === 'style'){ toast((S.cat === 'lora' ? 'LoRA' : '风格') + '挂载入口在「设置」里（演示占位）'); return; }
    pickFiles('all');
  };
  g.appendChild(add);
  updateStat();
}

function updateStat(){
  const i = S.all.filter(a => a.kind === 'img').length;
  const v = S.all.filter(a => a.kind === 'vid').length;
  const u = S.all.filter(a => a.kind === 'aud').length;
  const used = S.all.filter(isUsedAsset).length;
  $('filterStat').textContent = '图 ' + i + ' · 视频 ' + v + ' · 音频 ' + u + ' · 已用 ' + used;
  $('mediaCnt').textContent = '段 ' + (S.clips.length + S.clips2.length);
}

/* v3：顶行类型标签（再点已选标签 = 取消筛选看全部）+ 左列状态单选 + 检索框实时过滤：两维正交 */
document.querySelectorAll('#mTabs .mt').forEach(b => {
  b.onclick = () => {
    const c = b.dataset.cat;
    S.cat = (S.cat === c) ? 'all' : c;
    document.querySelectorAll('#mTabs .mt').forEach(x => x.classList.toggle('on', x.dataset.cat === S.cat));
    renderAll();
  };
});
document.querySelectorAll('#mFunnel button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('#mFunnel button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    S.st = b.dataset.st;
    renderAll();
  };
});
$('mediaSearch').oninput = e => { S.q = e.target.value; renderAll(); };

function pickFiles(target){
  const inp = $('filePick');
  inp.value = '';
  inp.dataset.target = target;
  inp.click();
}
$('filePick').onchange = e => {
  const target = e.target.dataset.target;
  const files = [...e.target.files];
  files.forEach(f => {
    const url = URL.createObjectURL(f);
    const kind = f.type.startsWith('video') ? 'vid' : f.type.startsWith('audio') ? 'aud' : 'img';
    const name = f.name.replace(/\.[^.]+$/, '');
    if(target === 'ref'){
      if(S.refs.length >= 9){ toast('参考图最多 9 张'); return; }
      S.refs.push({ id: uid(), url, name, sel: true });
    } else {
      S.all.push({ id: uid(), url, name, kind });
    }
  });
  renderRefs(); renderAll();
  toast('已添加 ' + files.length + ' 个素材');
};
$('addAll').onclick = () => pickFiles('all');

function previewAsset(a){
  const st = $('stage');
  st.querySelectorAll('img,video,audio').forEach(n => n.remove());
  $('stagePh').style.display = 'none';
  $('stageMeta').style.display = 'block';
  if(a.kind === 'vid'){
    const v = document.createElement('video');
    v.src = a.url; v.muted = true; v.controls = true;
    st.appendChild(v);
  } else if(a.kind === 'img'){
    const im = document.createElement('img');
    im.src = a.url;
    st.appendChild(im);
  } else {
    const au = document.createElement('audio');
    au.src = a.url; au.controls = true; au.preload = 'metadata'; au.style.maxWidth = '86%';
    st.appendChild(au);
    toast('音频素材：' + a.name);
  }
}
