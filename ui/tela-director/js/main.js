'use strict';
/* ================= 标签库 / 导航 / 监控 / 初始化 ================= */

/* ---------- 快捷标签库 ---------- */
const TAG_CATS = ['全部', '媒体引用', '角色/实体', '对白/台词', '画面风格', '动作/镜头'];
const TAGS = [
  ['<角色A>', 'c2'], ['<物品A>', 'c2'], ['<d>对白内容</d>', 'c3'],
  ['35mm胶片感', 'c4'], ['特写镜头', 'c4'], ['<场景A>', 'c2'], ['慢动作特写', 'c5'],
];
function renderTagCats(){
  const box = $('tagCats');
  box.innerHTML = '';
  TAG_CATS.forEach((c, i) => {
    const b = document.createElement('button');
    b.textContent = c;
    if(i === 0) b.classList.add('on');
    b.onclick = () => {
      box.querySelectorAll('button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
    };
    box.appendChild(b);
  });
  // v3：标签库顶行菜单尾部计数（旧「快捷标签库」名字头部已撤；renderTagChips 继续刷新此 span）
  const cnt = document.createElement('span');
  cnt.className = 'tg-cnt'; cnt.id = 'tagCnt'; cnt.textContent = '枚 #' + TAGS.length;
  box.appendChild(cnt);
}
function renderTagChips(){
  const box = $('tagChips');
  box.innerHTML = '';
  TAGS.forEach((t, i) => {
    const s = document.createElement('span');
    s.className = 'chip ' + t[1];
    s.innerHTML = t[0] + ' <span class="x">&#10005;</span>';
    s.onclick = e => {
      if(e.target.classList.contains('x')){
        TAGS.splice(i, 1);
        renderTagChips();
        return;
      }
      const ta = $('scriptBox');
      ta.value += (ta.value ? '\n' : '') + t[0];
      toast('已追加标签 ' + t[0]);
    };
    box.appendChild(s);
  });
  $('tagCnt').textContent = '枚 #' + TAGS.length;
}

/* ---------- 左导航高亮 ---------- */
document.querySelectorAll('.rail .item[data-nav]').forEach(it => {
  it.onclick = () => {
    document.querySelectorAll('.rail .item[data-nav]').forEach(x => x.classList.remove('on'));
    it.classList.add('on');
  };
});

/* ---------- GPU/CPU 假监控 ---------- */
setInterval(() => {
  const g = S.running ? 70 + Math.random() * 25 : 3 + Math.random() * 6;
  const v = S.running ? 14 + Math.random() * 6 : 1.2 + Math.random() * 0.8;
  const c = S.running ? 30 + Math.random() * 30 : 5 + Math.random() * 8;
  $('mGpu').textContent = g.toFixed(0) + '%';
  $('mVram').textContent = v.toFixed(1) + '/22G';
  $('mCpu').textContent = c.toFixed(0) + '%';
}, 1500);

/* ---------- 预置演示数据（对齐视频 t=520 状态） ---------- */
function seed(){
  const refDefs = [['主角', '#233a5e'], ['背景2', '#3a2a4e'], ['对手A', '#4e2330']];
  refDefs.forEach((rd, i) => {
    S.refs.push({ id: uid(), url: placeholder(300, 400, rd[1], rd[0]), name: rd[0], sel: i === 0 });
  });
  const clipDefs = [
    { start: 0,  dur: 12, color: '#2a1a3e', gens: 2 },
    { start: 12, dur: 10, color: '#1a2a3e', gens: 1 },
    { start: 22, dur: 8,  color: '#3e2a1a', gens: 1 },
    { start: 30, dur: 12, color: '#1a3e2a', gens: 1 },
    { start: 42, dur: 8,  color: '',        gens: 0 },
  ];
  clipDefs.forEach((cd, i) => {
    const versions = [];
    for(let k = 0; k < cd.gens; k++) versions.push(placeholder(320, 180, cd.color, '段' + (i + 1)));
    S.clips.push({
      id: uid(), start: cd.start, dur: cd.dur,
      versions, cur: versions.length - 1, gen: cd.gens > 0,
      join: 39, tags: i === 3 ? ['二采'] : [], sel: i === 3,
    });
  });
  S.auds.push({ id: uid(), start: 0, dur: 42, seedn: 12345 });
  // P6：预置逐句字幕小块（演示文案对齐视频台词）
  [[0, 6, '主角走进地下酒吧'], [8, 6, '对手 A 举起电锯'], [18, 5, '霓虹闪烁 · 烟雾缭绕'], [30, 6, '主角开场白']].forEach(sd => {
    S.subs.push({ id: uid(), start: sd[0], dur: sd[1], text: sd[2] });
  });
}

/* ---------- 初始化 ---------- */
function init(){
  seed();
  $('scriptBox').value =
    '<主角>：来自 <Picture 1>，身着深色战术夹克与黑色战术背心，黑色衬衫冷峻，右臂与拳头包裹着半透明蓝色能量光。\n\n' +
    '<背景 2>：来自 <Picture 2>，赛博朋克风格地下酒吧内部，木质吧台、酒柜、红蓝霓虹灯牌、烟雾缭绕。\n\n' +
    '<Picture 3> 包含3个角色，分别为：\n' +
    '<对手 A>：穿黑色皮衣，手持电锯，姿态充满威胁；\n' +
    '<对手 B>：穿红色机械义肢，手持电锯，姿态充满威胁；\n' +
    '<对手 C>：穿战术背心，肌肉发达，右臂有机械义肢。\n\n' +
    'summary:\n' +
    '[reference generation] 电影感质光，24fps，手持镜头晃动，蓝红霓虹光与酒吧暖光交织，高动态范围。';
  renderTagCats();
  renderTagChips();
  renderRefs();
  renderAll();
  layout();
  setPass(2);
  setPlayT(707 / 24);
}
init();
