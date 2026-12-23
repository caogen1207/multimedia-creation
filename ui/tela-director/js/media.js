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

function renderAll(){
  const g = $('allGrid');
  g.innerHTML = '';
  const list = S.all.filter(a =>
    S.filter === 'all' ||
    (S.filter === 'img' && a.kind === 'img') ||
    (S.filter === 'vid' && a.kind === 'vid') ||
    (S.filter === 'aud' && a.kind === 'aud')
  );
  list.forEach(a => {
    const d = document.createElement('div');
    d.className = 'card' + (S.clips.some(c => c.srcId === a.id) ? ' used' : ''); // P1：已排进时间轴的素材标"已添加"
    let inner;
    if(a.kind === 'vid') inner = '<video src="' + a.url + '" muted></video>';
    else if(a.kind === 'aud') inner = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--dim)">&#127925;</div>';
    else inner = '<img src="' + a.url + '">';
    d.innerHTML = inner + '<span class="tag">' + esc(a.name) + '</span><span class="added">已添加</span><span class="del">&#10005;</span>';
    d.draggable = true; // P17：素材卡可拖到时间轴（主轨或轨道2 空轨槽）自动落段
    d.ondragstart = e => {
      e.dataTransfer.setData('application/x-tela-asset', JSON.stringify({ id: a.id, kind: a.kind, name: a.name, url: a.url }));
      e.dataTransfer.effectAllowed = 'copy';
    };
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
  add.onclick = () => pickFiles('all');
  g.appendChild(add);
  updateStat();
}

function updateStat(){
  const i = S.all.filter(a => a.kind === 'img').length;
  const v = S.all.filter(a => a.kind === 'vid').length;
  const u = S.all.filter(a => a.kind === 'aud').length;
  $('filterStat').textContent = '图 ' + i + ' · 视频 ' + v + ' · 音频 ' + u;
  $('mediaCnt').textContent = '段 ' + S.clips.length;
}

document.querySelectorAll('.filters button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.filters button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    S.filter = b.dataset.f;
    renderAll();
  };
});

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
  st.querySelectorAll('img,video').forEach(n => n.remove());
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
    toast('音频素材：' + a.name);
  }
}
