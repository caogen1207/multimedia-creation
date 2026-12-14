// 发布前一致性探针：不加载模型、不开 SSH、不跑 GPU。
// 快照感知：本目录若为运行时编译快照（缺测试脚本），对缺失测试脚本只给 WARN；
// 版本/文案/files/引用一致性为 ERROR 级实检。完整自动检查请在源码仓库/完整 Release 运行。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const errors = [];
const warns = [];
const oks = [];

let pkg;
try {
  pkg = JSON.parse(read('package.json'));
} catch (e) {
  console.error('package.json 解析失败:', e.message);
  process.exit(1);
}

// 1) scripts 引用的脚本文件是否存在（快照缺测试脚本为 WARN）
const testScripts = new Set(['test', 'test:worker', 'check:package', 'check:privacy']);
for (const [name, cmd] of Object.entries(pkg.scripts || {})) {
  const m = String(cmd).match(/(?:node\s+)?(scripts\/[\w./-]+\.(?:mjs|js|py|sh))/);
  if (!m) continue;
  if (!existsSync(join(root, m[1]))) {
    if (testScripts.has(name)) warns.push(`[快照] script ${name} 引用不存在的 ${m[1]}（源码仓库应有）`);
    else errors.push(`script ${name} 引用不存在的 ${m[1]}`);
  }
}

// 2) 版本一致性：package.version 与 CHANGELOG 顶部条目
try {
  const top = read('CHANGELOG.md').match(/^##\s+([\d.]+)/m)?.[1];
  if (!top) errors.push('CHANGELOG 未找到版本条目');
  else if (top !== pkg.version) errors.push(`版本不一致: package=${pkg.version} CHANGELOG=${top}`);
  else oks.push(`版本一致: ${pkg.version}`);
} catch (e) {
  errors.push(`读取 CHANGELOG.md 失败: ${e.message}`);
}

// 3) 关键文件与 files 覆盖
const mustExist = [
  'cordis.patch.yml', 'README.md', 'README.en.md', 'AGENTS.md',
  'skills/h3-video/SKILL.md', 'skills/qwen-image/SKILL.md',
  'skills/h3-video/references/h3-ref2va-template.md',
  'skills/h3-video/references/h3-base-modes-template.md',
  'skills/h3-video/references/h3-tags-and-dialogue.md',
  'skills/qwen-image/references/qwen21-prompt-notes.md',
  'docs/CODE-REVIEW-CHECKLIST.md',
];
for (const f of mustExist) if (!existsSync(join(root, f))) errors.push(`缺少关键文件: ${f}`);
const files = pkg.files || [];
for (const f of mustExist) {
  const covered = files.some((g) => f.startsWith(g.replace(/\/$/, '') + '/') || g === f);
  if (!covered && !files.some((g) => g === 'docs/*.md' && f.startsWith('docs/')) && !files.some((g) => g === 'skills/**/*.md' && f.includes('/skills/') === false && f.startsWith('skills/'))) {
    // 简单 glob 判定：docs/*.md 覆盖 docs 顶层，skills/**/*.md 覆盖 skills 全部
    const docTop = files.includes('docs/*.md') && /^docs\/[^/]+\.md$/.test(f);
    const skillMd = files.includes('skills/**/*.md') && f.startsWith('skills/') && f.endsWith('.md');
    if (!docTop && !skillMd && !covered) warns.push(`files 可能未覆盖: ${f}`);
  }
}

// 4) 文案中性化残留（NSFW/purge 不应出现在用户可见元数据）
for (const f of ['package.json', 'README.md', 'README.en.md']) {
  try {
    const t = read(f);
    if (/nsfw|成人向|for purge/i.test(t)) errors.push(`${f} 仍含 NSFW/purge 文案`);
  } catch { /* handled above */ }
}

// 5) skills/**/*.md 是否覆盖 references
if (!files.includes('skills/**/*.md')) warns.push('files 未声明 skills/**/*.md，新增 references 可能不被打包');

if (oks.length) oks.forEach((m) => console.log('OK  ' + m));
if (warns.length) warns.forEach((m) => console.warn('WARN ' + m));
if (errors.length) {
  errors.forEach((m) => console.error('ERR  ' + m));
  console.error(`\ncheck-release 失败：${errors.length} 项错误。`);
  process.exit(1);
}
console.log(`\ncheck-release 通过（${warns.length} 项 WARN，快照环境属正常）。`);
