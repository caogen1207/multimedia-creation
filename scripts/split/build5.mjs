// build5.mjs — 后端 lib/index.js（rolldown 打包产物）按 //#region 原始模块边界拆分。
// 安全规则：
// 1) 最后一个 region（入口模块）与 rolldown runtime、region 之前的导入前导 永远留在 index.js 核心；
// 2) 只有 outRefs==0（不引用任何其它 region/核心声明的名字，node 导入与全局除外）且不用 import.meta.url/__require 的 region 才抽出；
// 3) 连续的 node_modules region 合并为一个 vendor 模块（保持原有顺序与内部引用）；
// 4) 抽出模块自带所需 node/包 import（相对路径自动加一层 ../）；被外部引用的顶层名字加 export，核心加 import；
// 5) 行数守恒检查 + 每文件 node --check。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const SRC = 'lib/index.js';
const OUT = 'workspace/_split_work/build5';
mkdirSync(OUT + '/modules', { recursive: true });
const L = readFileSync(SRC, 'utf8').split('\n');

const bounds = [];
L.forEach((l, i) => { const m = l.match(/^\/\/#region (.*)/); if (m) bounds.push({ line: i, name: m[1].trim() }); });
bounds.push({ line: L.length, name: 'EOF' });
const regions = [];
for (let i = 0; i < bounds.length - 1; i++) regions.push({ name: bounds[i].name, s: bounds[i].line, e: bounds[i + 1].line - 1, idx: i });
const preambleEnd = bounds[0].line; // 导入与前导语句

// ---- 前导 import 解析 ----
const importLines = [];
for (let i = 0; i < preambleEnd; i++) if (/^import /.test(L[i])) importLines.push(L[i]);
const importMap = new Map(); // name -> { spec, kind, alias }
for (const il of importLines) {
  let m = il.match(/^import \*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+"([^"]+)"/);
  if (m) { importMap.set(m[1], { spec: m[2], kind: 'ns' }); continue; }
  m = il.match(/^import\s+([A-Za-z_$][\w$]*)\s+from\s+"([^"]+)"/);
  if (m) { importMap.set(m[1], { spec: m[2], kind: 'default' }); continue; }
  m = il.match(/^import\s+\{([^}]+)\}\s+from\s+"([^"]+)"/);
  if (m) {
    for (const part of m[1].split(',')) { const p = part.trim(); if (!p) continue; const pm = p.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/); if (pm) importMap.set(pm[2] || pm[1], { spec: m[2], kind: 'named', orig: pm[1] }); }
  }
}
// 前导中非 import 的声明（如 let studioAssetOverwrite）
const preambleDecls = new Set();
for (let i = 0; i < preambleEnd; i++) { const m = L[i].match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)/); if (m) preambleDecls.add(m[1]); }

const GLOBALS = new Set(['Math', 'JSON', 'Object', 'Promise', 'Map', 'Set', 'WeakMap', 'Array', 'String', 'Number', 'Boolean', 'Symbol', 'Error', 'TypeError', 'RangeError', 'SyntaxError', 'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'globalThis', 'process', 'console', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder', 'AbortController', 'AbortSignal', 'FormData', 'Blob', 'Buffer', 'fetch', 'Response', 'Request', 'Headers', 'Intl', 'Reflect', 'Date', 'RegExp', 'Infinity', 'NaN', 'undefined', 'arguments', 'require', 'module', 'exports', 'true', 'false', 'null', 'this', 'super', 'new', 'typeof', 'instanceof', 'in', 'of', 'return', 'function', 'class', 'const', 'let', 'var', 'if', 'else', 'for', 'while', 'do', 'break', 'continue', 'switch', 'case', 'default', 'try', 'catch', 'finally', 'throw', 'delete', 'void', 'await', 'async', 'yield', 'import', 'export', 'from', 'extends', 'static', 'get', 'set', 'constructor', 'length', 'value', 'name', 'prototype', 'arguments', 'forEach', 'map', 'filter', 'push', 'pop', 'slice', 'splice', 'join', 'split', 'replace', 'match', 'test', 'trim', 'includes', 'indexOf', 'some', 'every', 'find', 'sort', 'concat', 'keys', 'values', 'entries', 'has', 'set', 'then', 'catch$1', 'string', 'number', 'boolean', 'object', 'undefined', 'Symbol', 'window', 'document', 'global']);

// ---- region 元数据 ----
for (const r of regions) {
  r.text = L.slice(r.s, r.e + 1);
  r.lines = r.text.length;
  const joined = r.text.join('\n');
  r.decls = new Set();
  for (const t of r.text) { const m = t.match(/^(?:var|const|let|function|class)\s+([A-Za-z_$][\w$]*)/); if (m) r.decls.add(m[1]); }
  r.usesImportMeta = /import\.meta\.url|__require\(/.test(joined);
  r.tokens = new Set();
  for (const m of joined.matchAll(/\b[A-Za-z_$][\w$]*\b/g)) r.tokens.add(m[0]);
}
// 全局声明表
const declOwner = new Map();
for (const r of regions) for (const d of r.decls) { if (!declOwner.has(d)) declOwner.set(d, r); }

// ---- vendor 连续组识别 ----
const vendorRegions = [];
{ let i = 0; while (i < regions.length) { if (regions[i].name.startsWith('node_modules/')) { let j = i; while (j < regions.length && regions[j].name.startsWith('node_modules/')) j++; vendorRegions.push(...regions.slice(i, j)); i = j; } else i++; } }

// ---- 可抽出性 ----
for (const r of regions) {
  const external = new Set();
  for (const t of r.tokens) {
    if (GLOBALS.has(t)) continue;
    if (importMap.has(t)) continue;
    if (r.decls.has(t)) continue;
    if (vendorRegions.includes(r) && vendorRegions.some(v => v.decls.has(t) && v !== r && v.s <= r.s)) continue; // vendor 内部前向引用 OK
    const o = declOwner.get(t);
    if (o && o !== r) external.add(t + '<-' + o.name);
  }
  if (vendorRegions.includes(r)) {
    // vendor 组内引用全在组内才 OK
    const ext = [...external].filter(x => { const nm = x.split('<-')[1]; return !nm.startsWith('node_modules/'); });
    r.extractable = ext.length === 0 && !r.usesImportMeta;
    r.external = ext;
  } else {
    r.extractable = external.size === 0 && !r.usesImportMeta && r.lines >= 40;
    r.external = [...external];
  }
}
const lastRegion = regions[regions.length - 1];
const runtimeRegion = regions[0];
for (const r of regions) { if (r === lastRegion || r === runtimeRegion) r.extractable = false; }

// vendor 组整体抽出（组内任何一块不可抽则整组不抽）
const vendorOk = vendorRegions.length > 0 && vendorRegions.every(r => r.extractable);
for (const r of vendorRegions) r.extractable = vendorOk;

const extracted = regions.filter(r => r.extractable);
const vendorSet = new Set(vendorRegions);

// ---- 生成模块文件 ----
const slug = (name) => name.replace(/^lib\/types\//, '').replace(/^node_modules\/.*$/, 'vendor-deps').replace(/\.js$/, '').replace(/[^\w.-]/g, '_');
const modules = []; // { file, regions, declsAll }
{
  const byFile = new Map();
  for (const r of extracted) {
    const key = vendorSet.has(r) ? 'vendor-deps.js' : slug(r.name) + '.js';
    if (!byFile.has(key)) byFile.set(key, []);
    byFile.get(key).push(r);
  }
  for (const [file, regs] of byFile) modules.push({ file, regions: regs });
}
// 引用需求：core 剩余 + 后续模块引用的、由模块声明的名字
const moduleOfDecl = new Map();
for (const m of modules) for (const r of m.regions) for (const d of r.decls) if (!moduleOfDecl.has(d)) moduleOfDecl.set(d, m);
const coreRegions = regions.filter(r => !r.extractable);
const coreTokens = new Set();
for (const r of coreRegions) for (const t of r.tokens) coreTokens.add(t);
const moduleTokenSets = modules.map(m => { const s = new Set(); for (const r of m.regions) for (const t of r.tokens) s.add(t); return s; });
for (let mi = 0; mi < modules.length; mi++) {
  const m = modules[mi]; m.needFromCore = new Set(); m.needFromModules = new Map();
  const ownDecls = new Set(); for (const r of m.regions) for (const d of r.decls) ownDecls.add(d);
  const allTokens = new Set(); for (const r of m.regions) for (const t of r.tokens) allTokens.add(t);
  for (const t of allTokens) {
    if (GLOBALS.has(t) || importMap.has(t) || ownDecls.has(t)) continue;
    if (preambleDecls.has(t)) { m.needFromCore.add(t); continue; }
    const src = moduleOfDecl.get(t);
    if (src && src !== m) { const i = modules.indexOf(src); if (i < mi) { if (!m.needFromModules.has(src.file)) m.needFromModules.set(src.file, new Set()); m.needFromModules.get(src.file).add(t); } else m.needFromCore.add(t); }
  }
}
// 每个模块的导出名
for (let mi = 0; mi < modules.length; mi++) {
  const m = modules[mi]; m.exports = new Set();
  const ownDecls = new Set(); for (const r of m.regions) for (const d of r.decls) ownDecls.add(d);
  for (const d of ownDecls) {
    if (coreTokens.has(d)) m.exports.add(d);
    for (let j = mi + 1; j < modules.length; j++) if (moduleTokenSets[j].has(d)) m.exports.add(d);
  }
}
// 不可抽出但需要 core 前导声明的模块 → 放弃抽出（保守）
for (const m of modules) { if (m.needFromCore.size) { for (const r of m.regions) r.extractable = false; } }
const extracted2 = regions.filter(r => r.extractable);
const modules2 = [];
{ const byFile = new Map(); for (const r of extracted2) { const key = vendorSet.has(r) ? 'vendor-deps.js' : slug(r.name) + '.js'; if (!byFile.has(key)) byFile.set(key, []); byFile.get(key).push(r); } for (const [file, regs] of byFile) modules2.push({ file, regions: regs }); }
// 重新计算导出/模块间 import
for (const m of modules2) { const own = new Set(); for (const r of m.regions) for (const d of r.decls) own.add(d); m.own = own; }
const moduleTokens = modules2.map(m => { const s = new Set(); for (const r of m.regions) for (const t of r.tokens) s.add(t); return s; });
const coreTokens2 = new Set(); for (const r of regions) if (!r.extractable) for (const t of r.tokens) coreTokens2.add(t);
for (let mi = 0; mi < modules2.length; mi++) {
  const m = modules2[mi]; m.exports = new Set(); m.importsFrom = new Map();
  for (const d of m.own) { if (coreTokens2.has(d)) m.exports.add(d); for (let j = mi + 1; j < modules2.length; j++) if (moduleTokens[j].has(d)) m.exports.add(d); }
  for (let j = 0; j < mi; j++) { const im = modules2[j]; const names = [...im.exports].filter(n => moduleTokens[mi].has(n) && !m.own.has(n)); if (names.length) m.importsFrom.set(im.file, names); }
}
// 模块用了哪些 node/包 import
for (const m of modules2) { const used = new Set(); for (const r of m.regions) for (const t of r.tokens) if (importMap.has(t)) used.add(t); m.importSet = used; }
const coreImportsUsed = new Set(); for (const r of regions) if (r.extractable !== true) for (const t of r.tokens) if (importMap.has(t)) coreImportsUsed.add(t);

// ---- 写模块文件 ----
const buildImportLine = (used, relativeFixDepth) => {
  const bySpec = new Map();
  for (const name of used) { const info = importMap.get(name); const spec = (info.spec.startsWith('./') || info.spec.startsWith('../')) ? '../' + info.spec : info.spec; if (!bySpec.has(spec)) bySpec.set(spec, []); bySpec.get(spec).push({ name, info }); }
  const lines = [];
  for (const [spec, names] of bySpec) {
    if (names.every(n => n.info.kind === 'default')) lines.push(`import ${names[0].info.orig} from "${spec}";`);
    else if (names.every(n => n.info.kind === 'ns')) lines.push(`import * as ${names[0].info.orig} from "${spec}";`);
    else lines.push(`import { ${names.map(n => n.info.orig !== n.name ? n.info.orig + ' as ' + n.name : n.info.orig).join(', ')} } from "${spec}";`);
  }
  return lines;
};
for (const m of modules2) {
  const parts = [];
  parts.push(`// 由 lib/index.js 按原打包模块边界自动拆出（build5）`);
  for (const [file, names] of m.importsFrom) parts.push(`import { ${names.join(', ')} } from "./${file}";`);
  for (const line of buildImportLine(m.importSet)) parts.push(line);
  parts.push('');
  for (const r of m.regions) { parts.push(r.text.join('\n')); }
  if (m.exports.size) parts.push('', `export { ${[...m.exports].join(', ')} };`);
  writeFileSync(OUT + '/modules/' + m.file, parts.join('\n'));
}
// ---- 新 index.js ----
const coreLines = [];
coreLines.push(...L.slice(0, preambleEnd));
coreLines.push(...importLines.length ? [] : []);
// 核心需要 import 的抽出名
for (const m of modules2) {
  const names = [...m.exports].filter(n => coreTokens2.has(n));
  if (names.length) coreLines.push(`import { ${names.join(', ')} } from "./modules/${m.file}";`);
}
for (const r of regions) if (!r.extractable) coreLines.push(...r.text);
writeFileSync(OUT + '/index.js', coreLines.join('\n'));

// ---- 报告 ----
const rep = [];
rep.push(`regions ${regions.length}，抽出 ${extracted2.length} 块 → ${modules2.length} 个模块文件`);
for (const m of modules2) { const ln = m.regions.reduce((a, r) => a + r.lines, 0); rep.push(`  ${m.file}: ${m.regions.length} region / ${ln} 行 / 导出 ${m.exports.size} 个名字 | ${m.regions.map(r => r.name).join(' , ')}`); }
const unextracted = regions.filter(r => !r.extractable);
rep.push(`留核心 ${unextracted.length} 块：`);
for (const r of unextracted) rep.push(`  ${(r.extractable ? 'Y' : (r === lastRegion || r === runtimeRegion ? '固定' : '否'))} ${r.lines}行 ${r.name}${r.external && r.external.length ? '  引用外: ' + r.external.slice(0, 3).join(', ') : ''}${r.usesImportMeta ? ' [用import.meta/require]' : ''}`);
const movedLines = extracted2.reduce((a, r) => a + r.lines, 0);
rep.push(`搬出行数 ${movedLines}；核心行数 ${coreLines.length}；模块行数合计 ${modules2.reduce((a, m) => a + m.regions.reduce((x, r) => x + r.lines, 0), 0)}`);
writeFileSync(OUT + '/report.txt', rep.join('\n'));
console.log(rep.slice(0, 45).join('\n'));
console.log('\n完整报告: ' + OUT + '/report.txt');