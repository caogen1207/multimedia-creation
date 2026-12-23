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
  cat: 'all',   // v3 类型维：all / img / vid / aud / lora / style（顶行标签）
  st: 'all',    // v3 状态维：all / used / unused（左列漏斗）；两维正交
  zoom: 18,    // 像素/秒
  playT: 0,
  playing: false,
  total: 50,
  selId: null,
  pass: 2,
  running: false,
  seed: 770712983,
};
let _uid = 1;
const uid = () => _uid++;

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
