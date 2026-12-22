// build6.mjs — 后端 bundle 拆分 v2：vendor 组整体抽出（自带 runtime 助手副本），
// 其它 region 仅当外部引用可用 vendor/副本/import 满足时才抽出。核心保持原相对顺序。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const SRC = 'workspace/_split_work/index.v3.js';
const OUT = 'workspace/_split_work/build6';
mkdirSync(OUT + '/modules', { recursive: true });
const L = readFileSync(SRC, 'utf8').split('\n');

const bounds = [];
L.forEach((l, i) => { const m = l.match(/^\/\/#region (.*)/); if (m) bounds.push({ line: i, name: m[1].trim() }); });
bounds.push({ line: L.length, name: 'EOF' });
const regions = [];
for (let i = 0; i < bounds.length - 1; i++) regions.push({ name: bounds[i].name, s: bounds[i].line, e: bounds[i + 1].line - 1, idx: i });
for (const r of regions) { r.text = L.slice(r.s, r.e + 1); r.lines = r.text.length; r.joined = r.text.join('\n'); }
const preambleEnd = bounds[0].line;

// import 解析
const importMap = new Map();
for (let i = 0; i < preambleEnd; i++) {
  const il = L[i]; if (!/^import /.test(il)) continue;
  let m = il.match(/^import \*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+"([^"]+)"/);
  if (m) { importMap.set(m[1], { spec: m[2], kind: 'ns', orig: m[1] }); continue; }
  m = il.match(/^import\s+([A-Za-z_$][\w$]*)\s+from\s+"([^"]+)"/);
  if (m) { importMap.set(m[1], { spec: m[2], kind: 'default', orig: m[1] }); continue; }
  m = il.match(/^import\s+\{([^}]+)\}\s+from\s+"([^"]+)"/);
  if (m) for (const part of m[1].split(',')) { const p = part.trim(); if (!p) continue; const pm = p.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/); if (pm) importMap.set(pm[2] || pm[1], { spec: m[2], kind: 'named', orig: pm[1] }); }
}
const preambleDecls = new Set();
for (let i = 0; i < preambleEnd; i++) { const m = L[i].match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/); if (m) preambleDecls.add(m[1]); }

// 顶层 generic 声明冲突检查（generic 过滤是否安全）
const GENERIC = new Set(['key', 'id', 'value', 'name', 'type', 'item', 'data', 'obj', 'list', 'arr', 'lines', 'result', 'fn', 'part', 'ch']);
const genericTop = [];
regions.forEach(r => { for (const t of r.text) { const m = t.match(/^(?:var|const|let)\s+([A-Za-z_$][\w$]*)\s*=/); if (m && GENERIC.has(m[1])) genericTop.push(m[1] + '@' + r.name); } });

const runtimeRegion = regions[0];
const runtimeNames = new Set();
for (const t of runtimeRegion.text) { const m = t.match(/^(?:var|const|let|function)\s+([A-Za-z_$][\w$]*)/); if (m) runtimeNames.add(m[1]); }
const runtimeLines = runtimeRegion.text;

const GLOBALS = new Set(['Math','JSON','Object','Promise','Map','Set','WeakMap','Array','String','Number','Boolean','Symbol','Error','TypeError','RangeError','SyntaxError','encodeURIComponent','decodeURIComponent','parseInt','parseFloat','isNaN','isFinite','globalThis','process','console','setTimeout','setInterval','clearTimeout','clearInterval','setImmediate','URL','URLSearchParams','TextEncoder','TextDecoder','AbortController','FormData','Blob','Buffer','fetch','Response','Request','Headers','Intl','Reflect','Date','RegExp','Infinity','NaN','arguments','true','false','null','undefined','window','document','queueMicrotask','structuredClone','escape','unescape']);

for (const r of regions) {
  r.decls = new Set();
  for (const t of r.text) { const m = t.match(/^(?:var|const|let|function|class)\s+([A-Za-z_$][\w$]*)/); if (m) r.decls.add(m[1]); }
  r.tokens = new Set(); for (const m of r.joined.matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*\b(?!\s*:)/g)) r.tokens.add(m[0]);
  r.selfImportMeta = /import\.meta\.url/.test(r.joined) && r !== runtimeRegion;
}
const declOwner = new Map();
for (const r of regions) if (r !== runtimeRegion) for (const d of r.decls) if (!declOwner.has(d)) declOwner.set(d, r);

const vendorRegions = regions.filter(r => r.name.startsWith('node_modules/'));
const vendorSet = new Set(vendorRegions);
const lastRegion = regions[regions.length - 1];

for (const r of regions) {
  if (r === runtimeRegion || r === lastRegion) { r.extractable = false; continue; }
  const external = new Set();
  for (const t of r.tokens) {
    if (GLOBALS.has(t) || importMap.has(t) || runtimeNames.has(t) || GENERIC.has(t)) continue;
    if (r.decls.has(t)) continue;
    if (vendorSet.has(r) && vendorSet.size) { const owners = [...declOwner.get(t) ? [declOwner.get(t)] : []]; if (owners.some(o => vendorSet.has(o))) continue; }
    const o = declOwner.get(t);
    if (o && o !== r) external.add(t + '<-' + o.name.replace(/^node_modules\//, 'nm:'));
  }
  // vendor 组：允许 __require（内置模块）与 runtime 副本；不允许自己摸 import.meta
  r.extractable = external.size === 0 && !r.selfImportMeta && (r.lines >= 40 || vendorSet.has(r));
  r.external = [...external];
}
// vendor 一组全有才抽
const vendorOk = vendorRegions.length > 0 && vendorRegions.every(r => r.extractable);
console.log('DBG vendorRegions=' + vendorRegions.length + ' vendorOk=' + vendorOk + ' flags=' + vendorRegions.map(r => `${r.extractable ? 1 : 0}/${r.lines >= 40 ? 1 : 0}/${r.selfImportMeta ? 1 : 0}/${r.external.length}`).join(' '));
for (const r of vendorRegions) r.extractable = vendorOk;

// 组装模块（vendor 合并；其余按 region 名）
const slug = (name) => name.replace(/^lib\/types\//, '').replace(/^node_modules\/.*$/, 'vendor-deps').replace(/\.js$/, '').replace(/[^\w.-]/g, '_');
let modules = [];
function assemble() {
  modules = [];
  const byFile = new Map();
  for (const r of regions) { if (!r.extractable) continue; const key = vendorSet.has(r) ? 'vendor-deps.js' : slug(r.name) + '.js'; if (!byFile.has(key)) byFile.set(key, []); byFile.get(key).push(r); }
  for (const [file, regs] of byFile) modules.push({ file, regions: regs });
  for (const m of modules) { m.own = new Set(); for (const r of m.regions) for (const d of r.decls) m.own.add(d); m.tokens = new Set(); for (const r of m.regions) for (const t of r.tokens) m.tokens.add(t); }
  const coreTokens = new Set();
  for (const r of regions) if (!r.extractable) for (const t of r.tokens) coreTokens.add(t);
  for (let mi = 0; mi < modules.length; mi++) {
    const m = modules[mi]; m.exports = new Set();
    for (const d of m.own) { if (coreTokens.has(d)) m.exports.add(d); for (let j = mi + 1; j < modules.length; j++) if (modules[j].tokens.has(d)) m.exports.add(d); }
    m.importsFrom = new Map(); m.runtimeCopies = new Set(); m.importSet = new Set();
    const unresolved = new Set();
    for (const t of m.tokens) {
      if (GLOBALS.has(t) || m.own.has(t) || GENERIC.has(t)) continue;
      if (runtimeNames.has(t)) { m.runtimeCopies.add(t); continue; }
      if (importMap.has(t)) { m.importSet.add(t); continue; }
      let done = false;
      for (const r of m.regions) if (r.decls.has(t)) { done = true; break; } // 同模块任意 region 的顶层声明
      if (done) continue;
      for (let j = 0; j < mi; j++) if (modules[j].exports.has(t)) { if (!m.importsFrom.has(modules[j].file)) m.importsFrom.set(modules[j].file, new Set()); m.importsFrom.get(modules[j].file).add(t); done = true; break; }
      if (done) continue;
      const o = declOwner.get(t);
      if (preambleDecls.has(t) || (o && !o.extractable)) unresolved.add(t);
    }
    m.unresolved = unresolved;
  }
}
assemble();
// 抽出模块不得带裸包 import（宿主只给入口注入 @deepseek-ai/*，子文件裸 import 解析必炸）。
// 裸包 token 若只是 region 内函数局部变量的影子（如 semver 里 const z），生成时跳过即可；若真的 col0 顶层引用则整个 region 退回。
{ const bareRegions = regions.filter(r => r.extractable && [...r.tokens].some(t => importMap.get(t)?.spec.startsWith('@'))); for (const r of bareRegions) { const bare = [...r.tokens].filter(t => importMap.get(t)?.spec.startsWith('@')); const col0 = r.text.some(t => bare.some(n => new RegExp('^\\s*(?:const|let|var|return|[=(,])[^\\w$]?\\b' + n + '\\b[^\\w$]*$').test(t) && !/^\s/.test(t))); if (col0) { console.log('DBG 裸包顶层真引用，退回核心: ' + r.name + ' (' + bare.join(',') + ')'); r.extractable = false; } else console.log('DBG 裸包影子跳过(局部变量): ' + r.name + ' (' + bare.join(',') + ')'); } }
// 有未解析依赖的模块 → 放弃抽出，重来一轮
for (let round = 0; round < 3; round++) {
  const bad = modules.filter(m => m.unresolved.size && m.file !== 'vendor-deps.js');
  if (!bad.length) break;
  for (const m of bad) for (const r of m.regions) r.extractable = false;
  assemble();
}
// vendor 若有未解析也放弃 vendor
{ const vm = modules.find(m => m.file === 'vendor-deps.js'); if (vm) console.log('DBG vendor unresolved=' + [...vm.unresolved].slice(0, 14).join(', ') + ' | exports=' + [...vm.exports].slice(0, 14).join(', ')); }
if (modules.some(m => m.file === 'vendor-deps.js' && m.unresolved.size)) { for (const r of vendorRegions) r.extractable = false; assemble(); }
// 零导出的模块会被核心忽略（孤儿）→ 退回核心
{ const orphans = modules.filter(m => !m.exports.size); if (orphans.length) { console.log('DBG 孤儿退回: ' + orphans.map(m => m.file).join(', ')); for (const m of orphans) for (const r of m.regions) r.extractable = false; assemble(); } }

// node import 行生成（相对路径加一层）
function importLines(used) {
  const bySpec = new Map();
  for (const name of used) { const info = importMap.get(name); if (!info) continue; if (info.spec.startsWith('@')) continue; const spec = /^(\.\/|\.\.\/)/.test(info.spec) ? '../' + info.spec : info.spec; if (!bySpec.has(spec)) bySpec.set(spec, []); bySpec.get(spec).push(info); }
  const out = [];
  for (const [spec, infos] of bySpec) {
    const uniq = [...new Map(infos.map(i => [i.orig, i])).values()];
    if (uniq.every(i => i.kind === 'default') && uniq.length === 1) out.push(`import ${uniq[0].orig} from "${spec}";`);
    else if (uniq.every(i => i.kind === 'ns')) out.push(`import * as ${uniq[0].orig} from "${spec}";`);
    else out.push(`import { ${uniq.map(i => i.orig).join(', ')} } from "${spec}";`);
  }
  return out;
}
const RUNTIME_LINE_OF = new Map();
for (const t of runtimeLines) { const m = t.match(/^(?:var|const|let|function)\s+([A-Za-z_$][\w$]*)/); if (m && !RUNTIME_LINE_OF.has(m[1])) { let end = runtimeLines.indexOf(t); for (let j = end; j < runtimeLines.length; j++) { if (/^};?\s*$/.test(runtimeLines[j]) && j > end) { end = j; break; } if (/^\S/.test(runtimeLines[j]) && j > end) { end = j - 1; break; } } RUNTIME_LINE_OF.set(m[1], runtimeLines.slice(runtimeRegion.text.indexOf(t), end + 1)); } }
for (const m of modules) {
  const parts = [`// 从 lib/index.js 按原打包模块边界自动拆出（build6）`];
  for (const [file, names] of m.importsFrom) parts.push(`import { ${[...names].join(', ')} } from "./${file}";`);
  // runtime 副本用到的 import（如 createRequire）必须一并补齐
  let copyOrdered = [];
  if (m.runtimeCopies.size) {
    const lines = new Set();
    for (const name of m.runtimeCopies) for (const line of (RUNTIME_LINE_OF.get(name) || [])) lines.add(line);
    copyOrdered = runtimeLines.filter(t => lines.has(t));
  }
  const allImports = new Set(m.importSet);
  for (const t of copyOrdered.join('\n').matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*\b(?!\s*:)/g)) if (importMap.has(t[0])) allImports.add(t[0]);
  for (const line of importLines(allImports)) parts.push(line);
  if (copyOrdered.length) parts.push('// rolldown runtime 助手副本', ...copyOrdered);
  parts.push('');
  for (const r of m.regions) parts.push(r.joined);
  if (m.exports.size) parts.push('', `export { ${[...m.exports].join(', ')} };`);
  writeFileSync(OUT + '/modules/' + m.file, parts.join('\n'));
}
// 新 index.js：前导 + 对模块的 import + 未抽出 region 原序
const coreLines = [...L.slice(0, preambleEnd)];
for (const m of modules) { const coreTokens = new Set(); for (const r of regions) if (!r.extractable) for (const t of r.tokens) coreTokens.add(t); const names = [...m.exports].filter(n => coreTokens.has(n)); if (names.length) coreLines.push(`import { ${names.join(', ')} } from "./modules/${m.file}";`); }
for (const r of regions) if (!r.extractable) coreLines.push(...r.text);
writeFileSync(OUT + '/index.js', coreLines.join('\n'));

// 报告
const rep = [];
rep.push(`顶层 generic 声明（过滤安全性）: ${genericTop.length ? genericTop.join(', ') : '无'}`);
for (const r of vendorRegions) if (!r.extractable) rep.push(`  vendor 不可抽 ${r.name} selfIM=${r.selfImportMeta} external=${r.external.slice(0, 6).join(' | ')}`);
for (const r of regions) if (!r.extractable && !vendorSet.has(r) && r !== runtimeRegion && r !== lastRegion && r.lines >= 40 && r.external.length && r.external.length <= 3) rep.push(`  候选差一点 ${r.name} (${r.lines}行) external=${r.external.join(' | ')}`);
rep.push(`regions ${regions.length}；抽出 ${regions.filter(r => r.extractable).length} 块 → ${modules.length} 个模块`);
for (const m of modules) { const ln = m.regions.reduce((a, r) => a + r.lines, 0); rep.push(`  [抽出] ${m.file}: ${m.regions.length} region / ${ln} 行 / 导出 ${[...m.exports].slice(0, 8).join(', ')}${m.exports.size > 8 ? '…' : ''}`); }
for (const m of modules) if (m.unresolved.size) rep.push(`  !! ${m.file} 未解析: ${[...m.unresolved].slice(0, 5).join(', ')}`);
const moved = regions.filter(r => r.extractable).reduce((a, r) => a + r.lines, 0);
rep.push(`搬出 ${moved} 行；新 index.js ${coreLines.length} 行（原 ${L.length}）`);
writeFileSync(OUT + '/report.txt', rep.join('\n'));
console.log(rep.join('\n'));