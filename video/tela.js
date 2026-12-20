// tela CLI bridge for the video backend.
//
// tela serve's HTTP API reports completed jobs but never writes the MP4 to a
// path the caller can reach (no url/file/path field, no /content route), so we
// drive `tela render -o <file>` directly instead. One process per shot, model
// reload included; measured 4.7 s load + 46.6 s render for 640x384 / 5.2 s.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';

export const telaDefaults = {
  binary: 'D:\\AI\\tela\\v0.5.25-sm75-cu134\\bin\\tela.exe',
  models: 'D:\\AI\\ComfyUI-aki-v3\\ComfyUI\\models',
  cache: 'D:\\AI\\tela\\v0.5.25-sm75-cu134\\cache',
  outputDir: 'D:\\AI\\tela\\v0.5.25-sm75-cu134\\out',
  cudaLib: 'D:\\AI\\tela\\v0.5.25-sm75-cu134\\bin',
  ffmpegDir: 'D:\\AI\\ffmpeg\\ffmpeg-master-latest-win64-gpl-shared\\bin',
  vramBudget: 'auto'
};

// tela resolves --checkpoint against $TELA_MODELS/<subdir>; the fl2va INT4 with
// the 6-step LoRA already fused in is the fast path, ref2va is the only
// checkpoint that accepts --ref/--first-frame/--last-frame reference conditioning.
export const checkpoints = {
  fl2va: {
    file: 'minimax-h3-fl2va-pika6step-int4.safetensors',
    label: 'MiniMax H3 FL2VA (6-step folded)',
    reference: false
  },
  ref2va: {
    file: 'minimax-h3-ref2va-int4.safetensors',
    label: 'MiniMax H3 Ref2VA (reference images)',
    reference: true
  }
};

// 640x384 is the size upstream benchmarks were taken at; 1312x736 is the same
// aspect at 4.3x the pixels and measured 268 s per 5 s shot. Keep both but make
// the expensive one explicit.
const sizes = {
  turbo480: { size: '640x384', spark: true, steps: null },
  quality480: { size: '640x384', spark: false, steps: null },
  turbo768: { size: '1312x736', spark: true, steps: null },
  quality768: { size: '1312x736', spark: false, steps: null }
};

const aspects = {
  landscape: { width: 832, height: 480 },
  portrait: { width: 480, height: 832 },
  square: { width: 640, height: 640 }
};

// The folded 6-step LoRA expects this sigma schedule; overriding it without a
// matching LoRA produces mush, so it stays pinned.
const KNOTS = '1.0,0.972973,0.923077,0.8,0.571429,0.333333,0.0';

export function isPreset(name) {
  return Object.hasOwn(sizes, name);
}

export function presetInfo(name) {
  return sizes[name];
}

/** tela wants an even frame count of the form 5 + 17k; 24 fps. */
export function frameCount(seconds) {
  return 5 + 17 * Math.ceil((seconds * 24 - 5) / 17);
}

function env(config) {
  const path = [config.cudaLib, config.ffmpegDir, process.env.PATH].filter(Boolean).join(';');
  return {
    ...process.env,
    PATH: path,
    TELA_MODELS: config.models,
    TELA_CACHE: config.cache,
    TELA_OUTPUT_DIR: config.outputDir,
    TELA_VRAM_BUDGET: config.vramBudget
  };
}

function mergeConfig(overrides = {}) {
  return { ...telaDefaults, ...overrides };
}

/**
 * Run tela with progress reporting. tela writes its live status to stderr as
 * `stages`/`render` lines, so we surface the last meaningful line instead of
 * making the caller wait blind.
 */
function runTela(args, { config, signal, onProgress }) {
  const envVars = env(config);
  return new Promise((resolve, reject) => {
    const child = spawn(config.binary, args, {
      env: envVars,
      windowsHide: true,
      cwd: join(config.binary, '..', '..'),
      signal
    });
    let stdout = '', stderr = '', tail = '';
    child.stdout.on('data', chunk => {
      stdout += chunk;
      if (stdout.length > 40000) stdout = stdout.slice(-20000);
    });
    child.stderr.on('data', chunk => {
      const text = chunk.toString();
      stderr = (stderr + text).slice(-8000);
      // The HUD redraws the same line with carriage returns; keep the last
      // non-empty fragment so progress reflects the newest stage, not the first.
      for (const line of text.split(/[\r\n]+/)) {
        const clean = line.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim();
        if (!clean) continue;
        tail = clean;
        onProgress?.(clean);
      }
    });
    child.on('error', reject);
    child.on('close', code => {
      if (signal?.aborted) return reject(Error('视频任务已取消。'));
      if (code === 0) return resolve({ stdout, stderr, tail });
      const reason = stderr.trim().split(/\r?\n/).filter(Boolean).slice(-4).join(' / ')
        || tail || 'tela 返回非零退出码 ' + code;
      reject(Error(reason.slice(0, 1800)));
    });
  });
}

async function exists(file) {
  try {
    await access(file, constants.R_OK);
    return true;
  } catch { return false; }
}

/**
 * Resolve what tela will actually use for a checkpoint, mirroring its own
 * search order (models/diffusion_models, models/checkpoints, models root).
 */
export async function resolveCheckpoint(config, file) {
  for (const candidate of [
    join(config.models, 'diffusion_models', file),
    join(config.models, 'checkpoints', file),
    join(config.models, file)
  ]) {
    if (await exists(candidate)) return candidate;
  }
  return null;
}

/** `tela doctor` output, parsed loosely — it prints labelled key/value lines. */
export async function doctor({ config: overrides, signal }) {
  const config = mergeConfig(overrides);
  const { stdout, stderr } = await runTela(['doctor'], { config, signal });
  const text = stdout + stderr;
  // Lines are "  .:=#  gpu    RTX 2080 Ti (sm_75) | 20.8 GB / 22.0 GB free |
  // supported"; doctor uses a decorative prefix and " | " joins the parts, so
  // strip both before matching the value.
  const field = (label) => {
    const match = new RegExp('^[^\\n]*?\\b' + label + '\\s+([^\\n]+)', 'im').exec(text);
    return match ? match[1].replace(/\s*\|\s*/g, ' | ').trim() : '';
  };
  return {
    status: 'ok',
    ok: /supported/i.test(text),
    gpu: field('gpu'),
    residency: field('residency'),
    host: field('host'),
    models: field('models'),
    weights: field('weights'),
    media: field('media'),
    raw: text.trim().slice(-2000)
  };
}

/**
 * Turn the saved LoRA stack into `--lora` values for tela.
 *
 * Entries are stored as `path|scale` (both optional on the right). tela's own
 * syntax is `file[:scale[:fold]]`, and repeating `--lora` stacks them. An empty
 * stack must still be sent as the literal `none`, otherwise tela falls back to
 * whatever it defaults to.
 */
function buildLoraArgs(entries) {
  const list = Array.isArray(entries)
    ? entries
    : typeof entries === 'string' ? entries.split('\n') : [];
  const out = [];
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const text = raw.trim();
    if (!text) continue;
    const bar = text.lastIndexOf('|');
    const path = (bar === -1 ? text : text.slice(0, bar)).trim();
    const scaleText = bar === -1 ? '' : text.slice(bar + 1).trim();
    if (!path) continue;
    if (!scaleText) {
      out.push(path);
      continue;
    }
    const scale = Number(scaleText);
    // A bad weight should not silently become 1.0 — surface it instead.
    if (!Number.isFinite(scale) || scale < 0 || scale > 2)
      throw Error('LoRA 权重应为 0–2，收到：' + scaleText);
    out.push(path + ':' + scale);
  }
  return out.length ? out : ['none'];
}

/**
 * Render one shot to `outPath`. Returns a receipt shaped like the old H3 tool
 * output so downstream consumers (film bridge, gallery) keep working.
 */
export async function render({
  prompt,
  negativePrompt,
  preset = 'turbo480',
  checkpointKey,
  durationSeconds = 5,
  aspect,
  steps,
  seed,
  references = [],
  firstFrame,
  lastFrame,
  audio = 'generate',
  loras,
  outputPath,
  config: overrides,
  signal,
  onProgress
}) {
  const config = mergeConfig(overrides);
  const spec = sizes[preset];
  if (!spec) throw Error('未知的档位：' + preset + '。可用 turbo480、quality480、turbo768、quality768。');
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) throw Error('提示词不能为空。');
  if (prompt.length > 12000) throw Error('提示词过长。');
  if (!Number.isFinite(durationSeconds) || durationSeconds < 1 || durationSeconds > 15)
    throw Error('每镜可请求 1–15 秒。');
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 0 || seed > 2147483647 || seed === -1))
    throw Error('随机种子应为 0–2147483647 的整数。');

  const wantsReference = references.length > 0 || Boolean(firstFrame) || Boolean(lastFrame);
  // An explicit checkpointKey wins so the same prompt can be compared across
  // weights; otherwise keep the reference-driven default.
  let checkpoint = wantsReference ? checkpoints.ref2va : checkpoints.fl2va;
  if (checkpointKey) {
    const picked = checkpoints[checkpointKey];
    if (!picked) throw Error('未知的模型：' + checkpointKey + '。可用 ' + Object.keys(checkpoints).join('、'));
    checkpoint = picked;
  }
  if (wantsReference && preset !== 'quality480' && preset !== 'quality768')
    throw Error('参考图使用 quality480 或 quality768。');

  const binaryPath = await resolveCheckpoint(config, checkpoint.file);
  if (!binaryPath) {
    throw Error('找不到 tela 权重 ' + checkpoint.file + '。请把它放到 ' + join(config.models, 'diffusion_models')
      + '，或改用 h3 模式走远程 ComfyUI。');
  }

  const dir = config.outputDir;
  await mkdir(dir, { recursive: true });
  const target = outputPath || join(dir, 'tela-' + randomUUID() + '.mp4');
  // ffmpeg picks the muxer from the extension, so the temp name must still end
  // in .mp4 — a bare ".part" suffix makes it fail with "Error initializing the
  // muxer ... Invalid argument".
  const part = target.replace(/\.mp4$/i, '') + '.' + randomUUID() + '.part.mp4';

  let shape = spec.size;
  if (aspect) {
    const a = aspects[aspect];
    if (!a) throw Error('画幅应为 landscape、portrait 或 square。');
    shape = a.width + 'x' + a.height;
  }

  // tela stacks LoRAs by repeating --lora; each entry is file[:scale[:fold]].
  // Entries come from config as "path|scale"; an empty stack means "--lora none".
  const loraArgs = buildLoraArgs(loras ?? config.loras);

  const args = [
    'render',
    '--checkpoint', checkpoint.file,
    '--quant', 'dit=w4a8',
    '--quant', 'text=int8',
    '--quant', 'vae-video-dec=int8',
    '--spark', spec.spark ? 'on' : 'off',
    '--lora', ...loraArgs,
    '--knots', KNOTS,
    '--audio', audio,
    '--prompt', prompt.trim(),
    '--size', shape,
    '--frames', String(frameCount(durationSeconds)),
    '--seed', String(seed ?? -1),
    '-o', part
  ];
  if (negativePrompt) args.push('--prompt-neg', negativePrompt);
  if (steps !== undefined && !spec.spark) {
    if (!Number.isInteger(steps) || steps < 4 || steps > 50) throw Error('质量档采样步数为 4–50 的整数。');
    args.push('--steps', String(steps));
  }
  for (const reference of references) args.push('--ref', reference);
  if (firstFrame) args.push('--first-frame', firstFrame);
  if (lastFrame) args.push('--last-frame', lastFrame);
  // Both --first-frame and --last-frame may be set together (FL2VA frame-pair mode);

  const startedAt = Date.now();
  try {
    await runTela(args, { config, signal, onProgress });
    const info = await stat(part);
    if (!info.size) throw Error('tela 没有写出视频文件。');
    await rename(part, target);
    const bytes = await readFile(target);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    return {
      status: 'complete',
      path: target,
      files: [target],
      seed: seed ?? -1,
      preset,
      size: shape,
      frames: frameCount(durationSeconds),
      actual_seconds: frameCount(durationSeconds) / 24,
      bytes: info.size,
      sha256,
      checkpoint: checkpoint.file,
      mode: wantsReference ? 'ref2va' : 'fl2va',
      engine: 'tela',
      elapsed_seconds: (Date.now() - startedAt) / 1000
    };
  } finally {
    await rm(part, { force: true }).catch(() => {});
  }
}

/** Report any stray tela processes so a stuck render can be spotted. */
export async function status({ config: overrides = {}, signal } = {}) {
  const config = mergeConfig(overrides);
  const running = await new Promise(resolve => {
    const child = spawn('tasklist', ['/FI', 'IMAGENAME eq tela.exe', '/FO', 'CSV', '/NH'], {
      windowsHide: true, signal
    });
    let out = '';
    child.stdout.on('data', c => { out += c; });
    child.on('error', () => resolve([]));
    child.on('close', () => {
      const rows = out.split(/\r?\n/).filter(line => line.includes('tela.exe'));
      resolve(rows.map(row => {
        const cells = row.split('","').map(c => c.replace(/^"|"$/g, ''));
        return { pid: Number(cells[1]) || null, session: cells[2], memory: cells[4] };
      }));
    });
  });
  const weights = [];
  for (const [key, info] of Object.entries(checkpoints)) {
    weights.push({ key, file: info.file, reference: info.reference, present: Boolean(await resolveCheckpoint(config, info.file)) });
  }
  return {
    status: 'ok',
    engine: 'tela',
    binary: config.binary,
    binary_present: await exists(config.binary),
    models: config.models,
    cache: config.cache,
    output: config.outputDir,
    processes: running,
    busy: running.length > 0,
    checkpoints: weights
  };
}
