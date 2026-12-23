'use strict';
/* ================= 全局状态与工具 ================= */
const $ = id => document.getElementById(id);
const FPS = 24;

const S = {
  clips: [],   // {id,start,dur,versions:[url],cur,gen,join,tags:[],sel}
  clips2: [],  // P17：轨道 2（次视频轨）的段，结构同 clips；空轨槽接受媒体架拖拽
  auds: [],    // {id,start,dur,seedn}
  subs: [],    // P6：字幕逐句小块 {id,start,dur,text,sel}
  refs: [],    // {id,url,name,sel}
  all: [],     // {id,url,name,kind}
  src: 'all',   // 媒体架来源维（批次B）：all / clip（选中片段引用的素材）/ fav（收藏）
  mtype: 'all', // 媒体架类型维（批次B）：all/img/vid/mus/voi/char/scene/prop/comp —— 与来源维两维求交
  favs: new Set(), // 收藏素材 id 集合（localStorage qstudio.tela.favs 持久 + M2 快照）
  sort: 'created', sortDir: 'desc', gcell: 90, // 媒体架批次C：排序键 created/imported/name/type/dur、升降序、卡片基准宽 px（localStorage 持久，见 media.js）
  zoom: 18,    // 像素/秒
  playT: 0,
  playing: false,
  total: 50,
  selId: null,
  pass: 2,
  running: false,
  seed: 770712983,
  /* D1：四条轨各自独立的轨道头状态（锁定 / 隐藏 / 静音），以及全局独奏（一次只独奏一条轨）
     —— 独奏不改写各自的 hidden/muted 原值：取消独奏后原状态原样回来（「再点取消恢复原状态」） */
  trackState: {
    v1:  { locked: false, hidden: false, muted: false }, // 主视频轨
    v2:  { locked: false, hidden: false, muted: false }, // 轨道 2（次视频轨）
    aud: { locked: false, hidden: false, muted: false }, // 音频轨
    sub: { locked: false, hidden: false, muted: false }, // 字幕轨
  },
  trackSolo: null,
  /* D2：手动标记点（标尺上的小旗） { id, t } */
  marks: [],
};
let _uid = 1;
const uid = () => _uid++;
/* M2：从配置还原现场后，把 uid 计数抬到旧 id 之上，避免新片段/标记/字幕与还原对象撞 id */
function ensureUidAbove(n){ if(typeof n === 'number' && Number.isFinite(n) && n + 1 > _uid) _uid = n + 1; }
window.ensureUidAbove = ensureUidAbove;

/* ================= D1：轨道状态读写（有效值 = 独奏覆盖在手动状态之上） ================= */
const TK_KEYS = ['v1', 'v2', 'aud', 'sub'];
const TK_LABELS = { v1: '主视频轨', v2: '轨道 2', aud: '音频轨', sub: '字幕轨' };
const TK_EL = { v1: 'vTrack', v2: 'vTrack2', aud: 'aTrack', sub: 'sTrack' };
function tkS(key){ return S.trackState[key]; }
function tkHidden(key){ return S.trackSolo ? S.trackSolo !== key : !!tkS(key).hidden; } // 有效隐藏（独奏时其它轨被藏）
function tkMuted(key){ return S.trackSolo ? S.trackSolo !== key : !!tkS(key).muted; } // 有效静音（独奏时其它轨被静）
function tkLocked(key){ return !!tkS(key).locked; }
function trackKeyOf(c){
  if(S.clips.indexOf(c) >= 0) return 'v1';
  if(S.clips2.indexOf(c) >= 0) return 'v2';
  if(S.auds.indexOf(c) >= 0) return 'aud';
  if(S.subs.indexOf(c) >= 0) return 'sub';
  return null;
}
function tkLockName(key){ return '「' + (TK_LABELS[key] || key) + '」已锁定，解锁后才能操作'; }

let _toastTimer = null;
function toast(msg){
  const t = $('toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { t.style.display = 'none'; }, 1900);
}

/* 确定性伪随机（波形用） */
function mulberry32(a){
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* 生成占位图（dataURL），避免外链依赖 */
function placeholder(w, h, color, text){
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1a1a22');
  grad.addColorStop(1, color || '#233a5e');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  if(text){
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.font = 'bold ' + Math.floor(h / 7) + 'px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
  }
  return c.toDataURL('image/png');
}

/* 秒 -> mm:ss.ms */
function fmtDur(sec){
  const m = Math.floor(sec / 60), s = sec % 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(2).padStart(5, '0');
}
/* 秒 -> mm:ss（标尺） */
function fmtClock(t){
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
/* HTML 转义：片段/素材名来自用户输入，进 innerHTML 前必须过一遍 */
function esc(s){
  return String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}
