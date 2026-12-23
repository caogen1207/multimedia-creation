import {applyVideoOptions, validateVideoOptions} from './advanced.js';
import { spawn } from 'node:child_process';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { connection, dataHome } from './connection.js';
import { basename, dirname, extname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import {imageType, limit as referenceLimit, uploadReferences, validateIds} from './references.js';
import * as tela from './tela.js';

export const name = 'h3-video';
export const inject = ['tools'];
import { registerStudio } from './studio.js';
const presets = ['turbo480', 'turbo768', 'quality480', 'quality768'];
const videos = join(dataHome, 'attachments', 'videos', 'h3');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Video engine selection. `tela` renders locally through the tela CLI; `remote`
// keeps the original ComfyUI-over-SSH path. The choice lives in the plugin
// config (settings page select), so there is one source of truth.
const engines = ['tela', 'remote'];

async function remote(args, signal) {
  const worker = await readFile(new URL('./worker.py', import.meta.url), 'utf8');
  const { cmd, argv, worker: config } = await connection();
  const payload = Buffer.from(JSON.stringify({ ...args, config })).toString('base64');
  const source = worker + '\nimport base64\ntry:\n    value = main(json.loads(base64.b64decode("' + payload +
    '")))\n    if value is not None: print(json.dumps(value))\nexcept Exception as exc:\n    sys.exit(ascii(str(exc)))\n';
  const binary = args.op === 'download';
  const limit = binary ? 128 * 1024 * 1024 : 65536;
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, argv, { signal, windowsHide: true, timeout: 140000 });
    const chunks = [];
    let bytes = 0, stderr = '';
    child.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > limit) child.kill();
      else chunks.push(chunk);
    });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-1500); });
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0 || bytes > limit) return reject(Error(stderr.trim() || 'H3 connection interrupted'));
      const raw = Buffer.concat(chunks);
      try { resolve(binary ? raw : JSON.parse(raw.toString('utf8'))); } catch (err) { reject(err); }
    });
    child.stdin.end(source);
  });
}

async function collect(id, signal, waitMs) {
  if (!uuid.test(id)) throw Error('请输入 H3 返回的完整任务 ID。');
  const until = Date.now() + waitMs;
  let result;
  do {
    result = await remote({ op: 'status', id }, signal);
    if (!['running', 'queued'].includes(result.status) || Date.now() >= until) break;
    await sleep(3500, undefined, { signal });
  } while (true);
  if (result.status !== 'complete') return result;
  await mkdir(videos, { recursive: true });
  const path = join(videos, id + '.mp4');
  const verified = bytes => bytes.length === result.bytes && createHash('sha256').update(bytes).digest('hex') === result.sha256;
  const cached = await readFile(path).catch(e => { if (e.code !== 'ENOENT') throw e; });
  if (!cached || !verified(cached)) {
    const data = await remote({ op: 'download', id }, signal);
    if (!verified(data)) throw Error('视频传输校验失败，请用同一任务 ID 重试。');
    const tmp = path + '.' + randomUUID() + '.part';
    try {
      await writeFile(tmp, data, { flag: 'wx', mode: 0o600 });
      await rename(tmp, path);
    } finally { await rm(tmp, { force: true }); }
  }
  const { file, sha256, ...receipt } = result;
  // 媒体架批次A：产出库同名 JSON sidecar（类型/时长/生成时间）。已存在不覆盖（wx），写失败不影响产出返回。
  await writeGenSidecar(path, {
    prompt: null, autoFill: false,
    profile: { checkpoint: null, loras: [] }, trim: null, cut: null,
    request: { seed: receipt.seed ?? null, sampler: null, cfg: null, crf: null, out: basename(path) },
    result: { ok: true, out: basename(path), frames: receipt.frames ?? null, cache_hit: true, decode_ms: null, dit_ms: null, encode_ms: null, wall_ms: null },
    error: null,
    mediaType: 'video', shotType: null, // 分镜类型待导演台生成语境接线（批次B/C）
    kind: 'vid', subtype: 'video', engine: 'remote', preset: receipt.preset ?? null,
    dur: Number.isFinite(receipt.actual_seconds) ? receipt.actual_seconds : null,
    generatedAt: null, createdAt: new Date().toISOString(),
  });
  return { ...receipt, path, playback_markdown: '[播放视频](/api/h3-video/video?id='+id+')' };
}

// 媒体架批次A：写素材 sidecar 到产出库（媒体架清单优先读 sidecar 定类型/标题/时长；见 lib/tela-director-backend.js）
async function writeGenSidecar(videoPath, meta) {
  try {
    await writeFile(join(dirname(videoPath), basename(videoPath, extname(videoPath)) + '.json'), JSON.stringify(meta, null, 1) + '\n', { flag: 'wx' });
  } catch { }
}

// Copy a finished tela file into the gallery so the studio page and the
// playback route can serve it exactly like a remote H3 clip.
async function adoptTelaFile(id, receipt) {
  await mkdir(videos, { recursive: true });
  const target = join(videos, id + '.mp4');
  const existing = await readFile(target).catch(e => { if (e.code !== 'ENOENT') throw e; });
  const digest = createHash('sha256');
  const bytes = await readFile(receipt.path);
  if (digest.update(bytes).digest('hex') !== receipt.sha256) throw Error('视频文件校验失败。');
  if (!existing) {
    const tmp = target + '.' + randomUUID() + '.part';
    try {
      await writeFile(tmp, bytes, { flag: 'wx', mode: 0o600 });
      await rename(tmp, target);
    } finally { await rm(tmp, { force: true }); }
  }
  return target;
}

// Reference images live in the attachment store; tela takes file paths.
const attachmentPath = (id) => {
  const digest = id.slice(7);
  return join(dataHome, 'attachments', 'v1', 'objects', digest.slice(0, 2), digest);
};

// The attachment store names objects by bare digest with no extension, but tela
// picks the decoder from the suffix and rejects anything it cannot classify.
// Hard-link each reference next to a name carrying the extension its magic
// bytes prove, so `--ref` gets a real media path without copying 16 MiB each.
const telaRefs = join(dataHome, 'attachments', 'videos', 'h3-refs');
async function telaReference(id, signal) {
  signal?.throwIfAborted();
  const source = attachmentPath(id);
  const info = await stat(source);
  if (info.size > referenceLimit) throw Error('每张参考图上限 16 MiB。');
  const bytes = await readFile(source);
  const target = join(telaRefs, id.slice(7) + '.' + imageType(bytes));
  await mkdir(telaRefs, { recursive: true });
  try {
    await link(source, target);
  } catch (error) {
    // A stale link from an interrupted run, or a filesystem without hard links.
    if (error.code !== 'EEXIST') {
      try { await writeFile(target, bytes); } catch (writeError) {
        if (writeError.code !== 'EEXIST') throw writeError;
      }
    }
  }
  await stat(target);
  return target;
}

// The host hands us the flat user settings (telaBinary, telaModels, ...), while
// the tela bridge wants short field names. Centralise the mapping and fall back
// to the local defaults so an unconfigured install still renders.
function telaConfig(raw = {}) {
  return {
    binary: raw.telaBinary || tela.telaDefaults.binary,
    models: raw.telaModels || tela.telaDefaults.models,
    cache: raw.telaCache || tela.telaDefaults.cache,
    outputDir: raw.telaOutputDir || tela.telaDefaults.outputDir,
    cudaLib: raw.telaCudaLib || tela.telaDefaults.cudaLib,
    ffmpegDir: raw.telaFfmpegDir || tela.telaDefaults.ffmpegDir,
    // "path|scale" strings saved by the settings page; tela stacks them.
    // Config normalises an empty array default to {}, so both shapes are handled.
    loras: (Array.isArray(raw.telaLoras) ? raw.telaLoras : []).filter((s) => typeof s === 'string' && s.trim()),
    vramBudget: raw.telaVramBudget || tela.telaDefaults.vramBudget
  };
}

async function submitTela({ prompt, reference_images = [], first_frame, last_frame, preset, duration_seconds = 5, aspect, steps, seed = randomInt(2147483648) }, id, config, onProgress, signal) {
  validateIds(reference_images);
  if (first_frame !== undefined) validateIds([first_frame]);
  const firstFramePath = first_frame !== undefined ? await telaReference(first_frame, signal) : undefined;
  if (last_frame !== undefined) validateIds([last_frame]);
  const lastFramePath = last_frame !== undefined ? await telaReference(last_frame, signal) : undefined;
  const references = [];
  for (const image of reference_images) references.push(await telaReference(image, signal));
  const settings = telaConfig(config);
  const receipt = await tela.render({
    prompt,
    preset,
    durationSeconds: duration_seconds,
    aspect,
    steps,
    seed,
    lastFrame: lastFramePath,
    references,
    firstFrame: firstFramePath,
    config: settings,
    signal,
    onProgress,
    outputPath: join(settings.outputDir, 'h3-' + id + '.mp4')
  });
  const path = await adoptTelaFile(id, receipt);
  // 媒体架批次A：tela 引擎产出 sidecar（提示词/分辨率/种子/时长——媒体架卡片可读名与类型都靠它）
  const [rW, rH] = String(receipt.size || '').split('x').map(Number);
  await writeGenSidecar(path, {
    prompt: prompt.trim(), autoFill: false,
    profile: { checkpoint: receipt.checkpoint || null, loras: [] }, trim: null, cut: null,
    request: { prompt: prompt.trim(), size: receipt.size, frames: receipt.frames, audio: 'generate', sampler: 'knots', cfg: null, seed, out: basename(path), crf: null },
    result: { ok: true, out: basename(path), frames: receipt.frames, width: rW || null, height: rH || null, cache_hit: false, decode_ms: null, dit_ms: null, encode_ms: null, wall_ms: Math.round((receipt.elapsed_seconds || 0) * 1000) },
    error: null,
    mediaType: 'video', shotType: null, // 分镜类型（角色/场景/道具/构图）待导演台生成语境接线（批次B/C）
    kind: 'vid', subtype: 'video', engine: 'tela', preset: receipt.preset, sha256: receipt.sha256,
    dur: receipt.actual_seconds,
    generatedAt: new Date().toLocaleString('sv-SE').slice(0, 19), createdAt: new Date().toISOString(),
  });
  return { ...receipt, path, id, playback_markdown: '[播放视频](/api/h3-video/video?id='+id+')' };
}

function tool(name, description, properties, required, execute) {
  return {
    name, description, parameters: { type: 'object', properties, required, additionalProperties: false },
    timeoutMs: 300000,
    output: {
      schema: { type: 'object', properties: {
        playback_markdown:{type:'string'}, status: {type: 'string'}, id: {type: 'string'}, path: {type: 'string'}, message: {type: 'string'},
        duration_seconds: {type:'number'}, frames: {type:'integer'}, actual_seconds: {type:'number'},
        reference_images:{type:'array',items:{type:'string'}}, mode:{type:'string'}, preset: {type: 'string'}, seed: {type: 'integer'}, bytes: {type: 'integer'}, port: {type: 'integer'},
        engine: {type:'string'}, elapsed_seconds: {type:'number'}, checkpoint: {type:'string'}, size: {type:'string'}
      }, required: ['status'] },
      presentationMeta: (_args,result) => ({status:result.status,id:result.id || '',message:result.message || ''}),
      render: (_args, result) => [{ type: 'text', text: JSON.stringify(result) }],
    },
    execute,
  };
}

async function submitRemote({prompt, reference_images = [], preset = reference_images?.length ? 'quality480' : 'turbo480', duration_seconds = 5, aspect, steps, seed = randomInt(2147483648)}, id, signal) {
  if (!uuid.test(id) || typeof prompt !== 'string' || !prompt.trim() || prompt.length > 12000 ||
      !presets.includes(preset) || !Number.isInteger(seed) || seed < 0 || seed > 2147483647) {
    throw Error('请检查任务 ID、提示词、档位或随机种子。');
  }
  if (!Number.isFinite(duration_seconds) || duration_seconds < 1 || duration_seconds > 15)
    throw Error('每镜可请求 1–15 秒。较长视频请按镜头拆分。');
  validateVideoOptions(preset, aspect, steps);
  validateIds(reference_images);
  if (reference_images.length && preset.startsWith('turbo')) throw Error('参考图使用 quality480 或 quality768。');
  const frames = 5 + 17 * Math.ceil((duration_seconds * 24 - 5) / 17);
  const [mode, res] = preset.match(/^(turbo|quality)(480|768)$/).slice(1);
  const filename = 'H3-' + (mode === 'turbo' ? 'Turbo' : 'Quality') + '-' + res + 'p-' + (mode === 'turbo' ? 8 : 20) + 'steps.json';

  if (reference_images.length) {
    const workflow = JSON.parse(await readFile(new URL('./workflows/H3-Reference-Quality.json',import.meta.url),'utf8'));
    const ref = workflow['136'].inputs;
    ref.width = res === '480' ? 864 : 1344;
    ref.height = Number(res);
    applyVideoOptions(workflow, aspect, steps);
    const ready = await remote({op:'prepare',id},signal);
    if (ready.existing) return ready.existing;
    const images = await uploadReferences(reference_images,ready.port,signal);
    images.forEach((image,index) => {
      const key = index === 0 ? '137' : String(200+index);
      workflow[key] = {class_type:'LoadImage',inputs:{image}};
      ref['ref_images.ref_image_'+index] = [key,0];
    });
    return remote({op:'submit',id,port:ready.port,reference_images,prompt:prompt.trim(),preset,seed,duration_seconds,frames,workflow},signal);
  }
  const override = join(dataHome,'h3-video','workflows',filename);
  const raw = await readFile(override,'utf8').catch(err => {
    if (err.code !== 'ENOENT') throw err;
    return readFile(new URL('./workflows/'+filename,import.meta.url),'utf8');
  });
  const workflow = JSON.parse(raw);
  applyVideoOptions(workflow, aspect, steps);
  return remote({ op: 'submit', id, prompt: prompt.trim(), preset, seed, duration_seconds, frames, workflow }, signal);
}

/**
 * Dispatch one shot to the configured engine. Both engines return a receipt
 * with `status`/`path`/`playback_markdown`; only the remote path needs polling.
 */
async function submitVideo(args, id, config, onProgress, signal) {
  const engine = args.engine || config.videoEngine || 'tela';
  if (engine === 'tela') return submitTela(args, id, config, onProgress, signal);
  if (engine === 'remote') return submitRemote(args, id, signal);
  throw Error('视频引擎应为 tela 或 remote。');
}

export function apply(ctx, options = {}) {
  // The host passes a live config object; read through it on every call so a
  // settings-page change takes effect without a plugin reload.
  const config = () => {
    const read = options.config;
    const raw = typeof read === 'function' ? read() : (read || {});
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v && typeof v === 'object' && 'get' in v ? v.get() : v]));
  };
  const engine = () => config().videoEngine || 'tela';

  // tela renders inline, so its clips have no remote job to poll. Report the
  // local file instead of asking ComfyUI about an ID it never issued.
  const collectAny = async (id, signal, waitMs) => {
    if (engine() === 'tela') {
      if (!uuid.test(id)) throw Error('任务 ID 无效');
      const path = join(videos, id + '.mp4');
      const bytes = await readFile(path).catch(e => { if (e.code !== 'ENOENT') throw e; });
      if (!bytes) return { status: 'missing', id, message: '本地没有这条视频，可能需要重新生成。' };
      return {
        status: 'complete', id, path, bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        engine: 'tela',
        playback_markdown: '[播放视频](/api/h3-video/video?id='+id+')'
      };
    }
    return collect(id, signal, waitMs);
  };

  ctx.inject(['webServer','attachments'], owner => registerStudio(owner, {
    videos, uuid,
    submitVideo: (args, id) => submitVideo(args, id, config()),
    collect: collectAny,
    engine,
    release: async () => engine() === 'tela'
      ? tela.status({ config: telaConfig(config()) })
      : remote({op:'release'}),
  }));

  ctx.tools.register(tool('h3_generate_video',
    '用 MiniMax H3 生成一个有声镜头。默认 tela 本地引擎；480p Turbo 预览用 turbo480，768p 质量档用 quality768（本地渲染明显更慢）。duration_seconds 指定 1–15 秒，默认 5 秒。按返回的任务 ID 继续查询，完成后将 playback_markdown 原样写入最终回复。',
    { reference_images:{type:'array',items:{type:'string'},description:'按 <Picture N> 顺序排列的 DSH 图片附件 ID；默认 quality480。tela 引擎下会切换到 Ref2VA 权重。'}, first_frame:{type:'string',description:'首帧图片的 DSH 附件 ID（sha256: 前缀）；用 quality480/768 + ref2va 权重。'}, last_frame:{type:'string',description:'尾帧图片的 DSH 附件 ID（sha256: 前缀）；用 quality480/768 + ref2va 权重。'}, prompt: {type:'string'}, duration_seconds: {type:'number',description:'单镜请求时长（秒），1–15，默认 5。'}, preset: {type:'string',enum:presets}, aspect:{type:'string',enum:['landscape','portrait','square']}, steps:{type:'integer',minimum:4,maximum:50,description:'仅质量档可覆盖采样步数。'}, seed: {type:'integer', description:'0 到 2147483647，可复现同档位的随机输入。'}, engine:{type:'string',enum:engines,description:'覆盖本次任务的视频引擎：tela 本地或 remote 远程，默认跟随插件设置。'} },
    ['prompt'], async (args, exec = {}) => {
      const id = exec.agent?.id && exec.callId ? stableId(exec.agent.id, exec.callId) : randomUUID();
      try {
        const result = await submitVideo(args, id, config(), undefined, exec.signal);
        // tela finishes inside the call; remote needs polling for its MP4.
        if (result.status === 'complete' && result.path) return { ...result, id };
        return await collectAny(id, exec.signal, 65000);
      } catch (err) { throw Error('H3 任务 ' + id + '：' + err.message); }
    }));
  ctx.tools.register(tool('h3_video_status',
    '用生成时返回的 ID 查询同一个任务，完成后校验并取回 MP4。可以在稍后的对话中继续取片。',
    {id:{type:'string'}}, ['id'], ({ id }, exec = {}) => collectAny(id, exec.signal, 40000)));
  ctx.tools.register(tool('h3_release_gpu',
    '视频处理结束后，释放由本插件启动的空闲工作台，以便 DSH Qwen 生图。外部工作台继续由其原入口管理。',
    {}, [], async (_args, exec = {}) => {
      if (engine() === 'tela') return tela.status({ config: telaConfig(config()), signal: exec.signal });
      return remote({ op:'release' }, exec.signal);
    }));
  ctx.tools.register(tool('tela_status',
    '查看 tela 本地视频引擎状态：可执行文件、权重就位情况、输出目录与残留进程。只读，不启动模型。',
    {}, [], async (_args, exec = {}) => tela.status({ config: telaConfig(config()), signal: exec.signal })));
  ctx.tools.register(tool('tela_doctor',
    '运行 tela doctor 诊断显卡架构、显存常驻层数、模型与 ffmpeg 可用性。不加载模型权重到显存做推理。',
    {}, [], async (_args, exec = {}) => tela.doctor({ config: telaConfig(config()), signal: exec.signal })));
}

function stableId(session, call) {
  const bytes = createHash('sha256').update(JSON.stringify([session, call])).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const s = bytes.toString('hex');
  return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join('-');
}

export { engines };
