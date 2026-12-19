"""YuE2 music micro-service: isolated ComfyUI (port 19490) + JSON API (19491).

Runs as its own process, fully separate from the Qwen image gateway (19488/19489).
Endpoints (all on 127.0.0.1):
  GET  /probe              -> comfy status, weights present
  POST /generate           -> {style, lyrics, duration, seed} -> {id}
  GET  /job?id=...         -> {status, progress, audio_url, path, ...}
  GET  /audio?path=...     -> raw audio bytes (flac/wav/mp3)

The service lazily starts ComfyUI from D:\\AI\\ComfyUI-aki-v3 on first generate,
submits the API graph from yue2_workflow.py, polls /history, and copies the
result into an output dir served back to the studio UI.
"""

import asyncio
import json
import os
import shutil
import subprocess
import sys
import time
import uuid
from pathlib import Path

from aiohttp import web

sys.path.insert(0, str(Path(__file__).resolve().parent))
from yue2_workflow import build_prompt, CKPT  # noqa: E402

# ---------- configuration ----------
COMFY_ROOT = Path(r"D:\AI\ComfyUI-aki-v3\ComfyUI")
PYTHON = Path(r"D:\AI\ComfyUI-aki-v3\python\python.exe")
COMFY_PORT = int(os.environ.get("YUE2_COMFY_PORT", "19490"))
SERVICE_PORT = int(os.environ.get("YUE2_SERVICE_PORT", "19491"))
COMFY = f"http://127.0.0.1:{COMFY_PORT}"
OUTPUT_DIR = Path(os.environ.get("YUE2_OUTPUT_DIR", str(Path(__file__).resolve().parent / "music_out")))
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

WEIGHTS = {
    "checkpoint": COMFY_ROOT / "models" / "checkpoints" / CKPT,
    "sheetsage2": COMFY_ROOT / "models" / "audio_encoders" / "sheetsage2_bf16.safetensors",
    "whisper": COMFY_ROOT / "models" / "stt" / "whisper" / "large-v3-turbo.pt",
}

JOBS = {}
comfy_proc = None
comfy_ready = False


def log(msg):
    print(f"[yue2 {time.strftime('%H:%M:%S')}] {msg}", flush=True)


def weights_status():
    return {k: {"path": str(v), "exists": v.exists(),
                "mb": round(v.stat().st_size / 1048576, 1) if v.exists() else 0}
            for k, v in WEIGHTS.items()}


async def http_json(session, method, url, **kw):
    async with session.request(method, url, timeout=30, **kw) as r:
        return await r.json()


async def ensure_comfy():
    """Start the isolated ComfyUI once, wait until /system_stats responds."""
    global comfy_proc, comfy_ready
    import aiohttp
    async with aiohttp.ClientSession() as s:
        try:
            st = await http_json(s, "GET", f"{COMFY}/system_stats")
            comfy_ready = True
            log("ComfyUI already up")
            return st
        except Exception:
            pass
    if comfy_proc and comfy_proc.poll() is not None:
        log(f"ComfyUI exited rc={comfy_proc.returncode}, restarting")
        comfy_proc = None
    if not comfy_proc:
        cmd = [str(PYTHON), "main.py", "--listen", "127.0.0.1",
               "--port", str(COMFY_PORT), "--disable-auto-launch"]
        log("starting isolated ComfyUI: " + " ".join(cmd))
        creation = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        comfy_proc = subprocess.Popen(
            cmd, cwd=str(COMFY_ROOT), creationflags=creation,
            stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    import aiohttp
    async with aiohttp.ClientSession() as s:
        for i in range(180):  # up to 3 min for cold start
            await asyncio.sleep(1)
            try:
                st = await http_json(s, "GET", f"{COMFY}/system_stats")
                comfy_ready = True
                log(f"ComfyUI ready after {i + 1}s")
                return st
            except Exception:
                if i % 20 == 19:
                    log(f"still waiting for ComfyUI ({i + 1}s)")
    raise RuntimeError("ComfyUI failed to become ready within 180s")


async def wait_history(client_id, prompt_id, timeout=1800):
    """Poll ComfyUI /history until this prompt_id completes."""
    import aiohttp
    async with aiohttp.ClientSession() as s:
        start = time.time()
        while time.time() - start < timeout:
            await asyncio.sleep(1.5)
            try:
                hist = await http_json(s, "GET", f"{COMFY}/history/{prompt_id}")
                if prompt_id in hist:
                    entry = hist[prompt_id]
                    status = entry.get("status", {})
                    if status.get("completed") or status.get("status_str") == "success":
                        return entry
                    if status.get("status_str") == "error":
                        raise RuntimeError("ComfyUI error: " + json.dumps(
                            status.get("messages", []), ensure_ascii=False)[:1000])
            except RuntimeError:
                raise
            except Exception:
                pass
    raise TimeoutError("generation timed out")


def find_audio_in_outputs(prompt_id, history_entry):
    """Locate the saved audio file via /history outputs gifs/audio list."""
    outs = history_entry.get("outputs", {})
    for node_id, node_out in outs.items():
        for key in ("audio", "gifs"):
            for item in node_out.get(key, []) or []:
                fn = item.get("filename")
                sub = item.get("subfolder", "")
                if not fn:
                    continue
                src = COMFY_ROOT / "output" / sub / fn
                if src.exists():
                    dst = OUTPUT_DIR / f"{prompt_id}_{fn}"
                    shutil.copy2(src, dst)
                    return str(dst)
    # fallback: newest audio file under output dir
    candidates = sorted(
        (p for p in (COMFY_ROOT / "output").rglob("*")
         if p.suffix.lower() in (".flac", ".wav", ".mp3")),
        key=lambda p: p.stat().st_mtime, reverse=True)
    if candidates:
        src = candidates[0]
        dst = OUTPUT_DIR / f"{prompt_id}_{src.name}"
        shutil.copy2(src, dst)
        return str(dst)
    return None


async def do_generate(job_id, style, lyrics, max_duration, seed):
    job = JOBS[job_id]
    try:
        job["status"] = "starting"
        job["phase"] = "拉起 ComfyUI"
        await ensure_comfy()
        job["phase"] = "提交工作流"
        prompt = build_prompt(
            style=style, lyrics=lyrics, max_duration=max_duration, seed=seed,
            filename_prefix=f"music/YuE2-{job_id[:8]}")
        import aiohttp
        async with aiohttp.ClientSession() as s:
            payload = {"prompt": prompt, "client_id": f"yue2-{job_id}"}
            r = await s.post(f"{COMFY}/prompt", json=payload, timeout=60)
            body = await r.json()
            if r.status != 200 or "prompt_id" not in body:
                raise RuntimeError("ComfyUI /prompt rejected: " + json.dumps(
                    body, ensure_ascii=False)[:1200])
            prompt_id = body["prompt_id"]
        job["prompt_id"] = prompt_id
        job["status"] = "running"
        job["phase"] = "生成中"
        log(f"job {job_id} submitted as {prompt_id}")
        hist = await wait_history(f"yue2-{job_id}", prompt_id)
        path = find_audio_in_outputs(prompt_id, hist)
        if not path or not Path(path).exists() or Path(path).stat().st_size < 1024:
            raise RuntimeError("生成结束但产物为空或缺失")
        job.update(status="complete", path=path, phase="完成",
                   size_bytes=Path(path).stat().st_size,
                   audio_url=f"/audio?file={Path(path).name}",
                   elapsed_seconds=round(time.time() - job["started"], 1))
        log(f"job {job_id} complete: {path} ({job['size_bytes']} bytes, {job['elapsed_seconds']}s)")
    except Exception as e:
        job.update(status="failed", error=str(e)[:1500],
                   phase="失败",
                   elapsed_seconds=round(time.time() - job["started"], 1))
        log(f"job {job_id} failed: {e}")


# ---------- HTTP handlers ----------
async def probe(request):
    return web.json_response({
        "ok": True,
        "weights": weights_status(),
        "comfy_port": COMFY_PORT,
        "comfy_ready": comfy_ready,
        "output_dir": str(OUTPUT_DIR),
    })


async def generate(request):
    data = await request.json()
    style = (data.get("style") or "").strip()
    lyrics = (data.get("lyrics") or "").strip()
    if not style and not lyrics:
        return web.json_response({"error": "风格描述与歌词不能都为空"}, status=400)
    duration = min(max(float(data.get("duration", 30)), 5), 180)
    seed = int(data.get("seed", 1))
    job_id = uuid.uuid4().hex
    JOBS[job_id] = {
        "status": "queued", "phase": "排队中", "started": time.time(),
        "style": style[:200], "duration": duration,
    }
    asyncio.create_task(do_generate(job_id, style, lyrics, duration, seed))
    return web.json_response({"id": job_id}, status=202)


async def job(request):
    jid = request.query.get("id", "")
    j = JOBS.get(jid)
    if not j:
        return web.json_response({"error": "未知任务"}, status=404)
    return web.json_response({k: v for k, v in j.items() if k != "started"})


async def audio(request):
    name = request.query.get("file", "")
    if not name:
        return web.Response(status=400)
    p = (OUTPUT_DIR / Path(name).name).resolve()
    # only serve files from our output dir
    if OUTPUT_DIR.resolve() not in p.parents:
        return web.Response(status=403)
    if not p.exists():
        return web.Response(status=404)
    suffix = p.suffix.lower()
    ctype = {".flac": "audio/flac", ".wav": "audio/wav", ".mp3": "audio/mpeg"}.get(suffix, "application/octet-stream")
    return web.FileResponse(p, headers={"content-type": ctype,
                                        "cache-control": "no-store",
                                        "accept-ranges": "bytes"})


def main():
    app = web.Application()
    app.router.add_get("/probe", probe)
    app.router.add_post("/generate", generate)
    app.router.add_get("/job", job)
    app.router.add_get("/audio", audio)
    log(f" YuE2 service listening on 127.0.0.1:{SERVICE_PORT} (comfy {COMFY_PORT})")
    web.run_app(app, host="127.0.0.1", port=SERVICE_PORT)


if __name__ == "__main__":
    main()
