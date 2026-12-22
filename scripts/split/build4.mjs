// build4.mjs — 方案C：把 common.js 里的 旧视频表单 / 资产库 / 上传参考 三块拆出独立文件。
// 现有 image.js/music.js/voice.js 内容保持不变，仅作为"固定秩"参与审计。
// 新加载顺序：common → image → music → voice → upload → assets → video-legacy。
// 审计：加载期传递闭包按文件秩；可变块（原 common）只允许被"更早加载的需求"拉回，绝不改写固定文件。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('workspace/_split_work/build4', { recursive: true });

const STMT = /^(?:const |let |var |class |function |async function |\(function|\(async function|\(|\/\*|\/\/|window\.|document\.|if[ (]|for[ (]|while[ (]|try \{|switch[ (]|throw |[A-Za-z_$][\w$]*(?:\.|\(|\[))/;
function chunkify(lines) {
  const cands = [0];
  for (let i = 1; i < lines.length; i++) { const l = lines[i]; if (l.length && !/^\s/.test(l) && STMT.test(l)) cands.push(i); }
  let chunks = cands.map((s, i) => ({ s, e: i + 1 < cands.length ? cands[i + 1] - 1 : lines.length - 1, lines }));
  const valid = (c) => { try { new Function(c.lines.slice(c.s, c.e + 1).join('\n')); return true; } catch (e) { return false; }; };
  let m = true, g = 0;
  while (m && g++ < 2000) {
    m = false;
    for (let i = 0; i < chunks.length; i++) {
      if (valid(chunks[i])) continue;
      if (i + 1 < chunks.length) { chunks[i].e = chunks[i + 1].e; chunks.splice(i + 1, 1); m = true; break; }
      if (i > 0) { chunks[i - 1].e = chunks[i].e; chunks.splice(i, 1); m = true; break; }
      break;
    }
  }
  return chunks;
}
const DECL_FIRST = [
  /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/,
  /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/,
  /^class\s+([A-Za-z_$][\w$]*)/,
  /^Object\.defineProperty\(\s*window\s*,\s*['"]([A-Za-z_$][\w$]*)['"]/,
  /^window\.([A-Za-z_$][\w$]*)\s*=/,
];
const RANK = { COMMON: 0, IMG: 1, MUS: 2, VOI: 3, UPLOAD: 4, ASSETS: 5, VID: 6 };
const RANK_LABEL = ['COMMON', 'IMG', 'MUS', 'VOI', 'UPLOAD', 'ASSETS', 'VID'];

const commonLines = readFileSync('workspace/_split_work/common.v3.js', 'utf8').split('\n');
const fixedSrc = { IMG: 'ui/panels/image.js', MUS: 'ui/panels/music.js', VOI: 'ui/panels/voice.js' };

const mutable = chunkify(commonLines);
const fixed = [];
for (const lb of ['IMG', 'MUS', 'VOI']) {
  const lines = readFileSync(fixedSrc[lb], 'utf8').split('\n');
  for (const c of chunkify(lines)) { c.label = lb; c.fromFixed = true; fixed.push(c); }
}

function meta(c, lines) {
  c.text = lines.slice(c.s, c.e + 1);
  const first = c.text[0] || '';
  c.decls = [];
  for (const p of DECL_FIRST) { const m = first.match(p); if (m) { c.decls.push(m[1]); break; } }
  if (/^(const|let|var)\s/.test(first)) { const multi = first.match(/,\s*([A-Za-z_$][\w$]*)\s*=/g); if (multi) for (const m of multi) c.decls.push(m.match(/([A-Za-z_$][\w$]*)/)[1]); }
  if (!c.decls.length) {
    for (const t of c.text) { const tt = t.trim(); if (!tt || /^(\/\/|\/\*)/.test(tt)) continue; for (const p of DECL_FIRST) { const m = tt.match(p); if (m) { c.decls.push(m[1]); break; } } break; }
  }
  const isDeclOnly = /^(?:(?:async\s+)?function\b|class\b|(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)|\/\*|\/\/)/.test(first.trim());
  c.executesNow = !isDeclOnly;
  c.identifiers = new Set();
  for (const m of c.text.join('\n').matchAll(/\b[A-Za-z_$][\w$]*\b/g)) c.identifiers.add(m[0]);
}
mutable.forEach((c, i) => { c.idx = i; c.fromFixed = false; c.label = 'COMMON'; meta(c, commonLines); });
fixed.forEach((c) => meta(c, c.lines));
[...mutable, ...fixed].forEach((c, i) => { c.gidx = i; });

// ---------- 种子分类（仅可变块）----------
const RE_VID = /#vid(?!(eo))|vidSeed|vidDur|vidMode|renderVid|setVidMode|vidStruct|vidSteps|vidPrompt|vidRef|vidStamp|vidCanvas|showVideo|renderVideo|initVideoControls/i;
const RE_ASSETS = /asset|Asset|thumb|Thumb|gallery|Gallery|待生成|lib:|对比|compare/i;
const RE_UPLOAD = /upload|Upload|Drop|Blob|dataURL|FileReader|paste/i;
for (const c of mutable) {
  const t = c.text.join('\n');
  if (RE_VID.test(t)) { c.label = 'VID'; c.reason = 'seed-vid'; }
  else if (RE_ASSETS.test(t)) { c.label = 'ASSETS'; c.reason = 'seed-assets'; }
  else if (RE_UPLOAD.test(t)) { c.label = 'UPLOAD'; c.reason = 'seed-upload'; }
  if (t.includes('location.hash') || t.includes('switchPanel')) { c.label = 'COMMON'; c.pinned = true; c.reason = 'pinned-shell'; }
}
// 区间传播：首个与末个 VID 种子块之间残留的 COMMON 块归入 VID（被钉块与触碰其它页 DOM 的块除外）
{
  const vids = mutable.filter(c => c.label === 'VID');
  if (vids.length) {
    const lo = Math.min(...vids.map(c => c.idx)), hi = Math.max(...vids.map(c => c.idx));
    const RE_OTHER_PANEL = /#img[A-Z]|#mus[A-Z]|#voi[A-Z]|panel-image|panel-music|panel-voice|panel-video/;
    for (const c of mutable) {
      if (c.idx < lo || c.idx > hi || c.label !== 'COMMON' || c.pinned) continue;
      if (RE_OTHER_PANEL.test(c.text.join('\n'))) continue;
      c.label = 'VID'; c.reason = 'span';
    }
  }
}

// ---------- 声明表（全部块）----------
const owner = new Map(); const ambiguous = new Set();
for (const c of [...mutable, ...fixed]) for (const d of c.decls) { if (owner.has(d)) { ambiguous.add(d); } else owner.set(d, c); }
for (const n of ambiguous) owner.delete(n);

function computeRequiredRank() {
  const need = new Map(); const queue = [];
  const relax = (n, r) => { const cur = need.get(n); if (cur === undefined || r < cur) { need.set(n, r); queue.push([n, r]); } };
  for (const c of [...mutable, ...fixed]) if (c.executesNow) for (const n of c.identifiers) relax(n, RANK[c.label]);
  while (queue.length) { const [n, r] = queue.pop(); const o = owner.get(n); if (o && !o.executesNow) for (const m of o.identifiers) relax(m, r); }
  return need;
}

const moves = []; const movedNames = new Set();
let residual = []; let round = 0;
while (round++ < 30) {
  let guard = 0; let changed = true;
  while (changed && guard++ < 400) {
    changed = false;
    // 三明治 + 吸收（仅可变块）
    for (let i = 0; i < mutable.length; i++) {
      const c = mutable[i];
      if (c.label !== 'COMMON' || c.pinned) continue;
      const l = mutable[i - 1], r = mutable[i + 1];
      if (l && r && l.label === r.label && l.label !== 'COMMON') { c.label = l.label; c.reason = 'sandwich'; changed = true; }
    }
    for (const c of mutable) {
      if (c.label !== 'COMMON' || !c.executesNow || c.pinned) continue;
      let best = null;
      for (const n of c.identifiers) { const o = owner.get(n); if (o && o !== c && !o.fromFixed && o.label !== 'COMMON') { if (!best || Math.abs(c.s - o.s) < Math.abs(c.s - best.s)) best = o; } }
      if (best && Math.abs(c.s - best.s) <= 14) {
        let conflict = false;
        for (const n of c.identifiers) { const o = owner.get(n); if (o && o !== c && !o.fromFixed && o.label !== 'COMMON' && o.label !== best.label && Math.abs(c.s - o.s) <= 14) conflict = true; }
        if (!conflict) { c.label = best.label; c.reason = `bind→${best.reason || best.label}`; changed = true; }
      }
    }
    const need = computeRequiredRank();
    for (const [n, r] of need) {
      const o = owner.get(n);
      if (o && !o.fromFixed && RANK[o.label] > r) {
        o.label = r >= 4 ? RANK_LABEL[r] : 'COMMON'; o.reason = `closure(${n}→${o.label})`;
        const key = n + '@' + o.s;
        if (!movedNames.has(key)) { movedNames.add(key); moves.push({ name: n, line: o.s + 1, to: o.label }); }
        changed = true;
      }
    }
  }
  residual = [];
  for (const [n, r] of computeRequiredRank()) {
    const o = owner.get(n);
    if (o && RANK[o.label] > r) {
      residual.push(`${n} 需≤${RANK_LABEL[r]} 现${o.label}${o.fromFixed ? '(固定!)' : ''}`);
      if (!o.fromFixed) {
        o.label = r >= 4 ? RANK_LABEL[r] : 'COMMON'; o.reason = `closure-extra(${n})`;
        const key = n + '@' + o.s;
        if (!movedNames.has(key)) { movedNames.add(key); moves.push({ name: n, line: o.s + 1, to: o.label }); }
      }
    }
  }
  if (!residual.length) break;
}

// ---------- 组装 ----------
const groups = { COMMON: [], UPLOAD: [], ASSETS: [], VID: [] };
for (const c of mutable) groups[c.label].push(c);
const out = {};
for (const lb of Object.keys(groups)) out[lb] = groups[lb].map(c => c.text.join('\n')).join('\n');
let syntaxOk = true;
for (const lb of Object.keys(out)) { if (out[lb]) { try { new Function(out[lb]); } catch (e) { syntaxOk = false; } } }
const integrity = [];
for (const c of mutable) {
  const t = c.text.join('\n'); let cnt = 0;
  for (const lb of Object.keys(out)) cnt += out[lb].includes(t) ? 1 : 0;
  if (cnt !== 1) integrity.push({ s: c.s + 1, cnt });
}
const totalLines = mutable.reduce((a, c) => a + (c.e - c.s + 1), 0);

// ---------- 新 studio.html ----------
const H = readFileSync('workspace/_split_work/studio.v3.html', 'utf8').split('\n');
let s0 = -1, sEnd = -1;
for (let i = 0; i < H.length; i++) {
  const isPanelScript = H[i].includes('<script') && H[i].includes('/api/qwen-studio/panels/');
  if (isPanelScript && s0 < 0) s0 = i;
  if (isPanelScript) sEnd = i;
}
if (s0 < 0 || sEnd < s0) { console.log('!! 找不到 panels script 行，中止'); process.exit(1); }
const nh = [...H];
nh.splice(s0, sEnd - s0 + 1,
  '  <script src="/api/qwen-studio/panels/common.js"></script>',
  '  <script src="/api/qwen-studio/panels/image.js"></script>',
  '  <script src="/api/qwen-studio/panels/music.js"></script>',
  '  <script src="/api/qwen-studio/panels/voice.js"></script>',
  '  <script src="/api/qwen-studio/panels/upload.js"></script>',
  '  <script src="/api/qwen-studio/panels/assets.js"></script>',
  '  <script src="/api/qwen-studio/panels/video-legacy.js"></script>');

// ---------- 输出 ----------
writeFileSync('workspace/_split_work/build4/common.js', out.COMMON);
writeFileSync('workspace/_split_work/build4/upload.js', out.UPLOAD);
writeFileSync('workspace/_split_work/build4/assets.js', out.ASSETS);
writeFileSync('workspace/_split_work/build4/video-legacy.js', out.VID);
writeFileSync('workspace/_split_work/build4/studio.new.html', nh.join('\n'));
const rep = [];
rep.push(`common.js 可变块 ${mutable.length} 个 / ${commonLines.length} 行；固定文件块 ${fixed.length} 个`);
for (const lb of ['COMMON', 'UPLOAD', 'ASSETS', 'VID']) {
  const kb = out[lb] ? Buffer.byteLength(out[lb]) / 1024 : 0;
  rep.push(`${lb}: ${groups[lb].length} 块 / ${out[lb] ? out[lb].split('\n').length : 0} 行 / ${kb.toFixed(1)}KB`);
}
rep.push(`可变块行合计 ${totalLines} vs common ${commonLines.length} ${totalLines === commonLines.length ? '✓' : '✗'}`);
rep.push(`输出文件语法: ${syntaxOk ? 'OK' : '✗'}`);
rep.push(`完整性(每块恰好一个文件): ${integrity.length ? JSON.stringify(integrity.slice(0, 12)) : '全部 ✓'}`);
rep.push(`残留跨页加载期冲突: ${residual.length ? residual.join(' | ') : '无'}`);
rep.push(`审计归位调整 (${moves.length}):`);
for (const m of moves) rep.push(`  ${m.name} (common行${m.line}) → ${m.to}`);
writeFileSync('workspace/_split_work/build4/report.txt', rep.join('\n'));
console.log(rep.slice(0, 40).join('\n'));
console.log('\n完整报告: workspace/_split_work/build4/report.txt');
