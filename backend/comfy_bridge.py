"""One-shot bridge: submit one job to a backend-managed ComfyUI via the native /prompt API.

The Node backend owns the ComfyUI process lifecycle (launch, keep warm, idle kill);
this bridge only builds the workflow graph, submits it, waits, and saves the PNG.
"""
import argparse
import hashlib
import json
import os
import shutil
import sys
import threading
import time
import urllib.request
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import qwen_workflow as qw


def http_json(url, data=None, timeout=900):
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"content-type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


JOB_LOCK = threading.Lock()


def write_job(folder, job):
    data = json.dumps(job, ensure_ascii=False, indent=2)
    with JOB_LOCK:
        for _ in range(6):
            try:
                tmp = folder / "job.json.tmp"
                tmp.write_text(data, encoding="utf-8")
                os.replace(tmp, folder / "job.json")
                return
            except PermissionError:
                time.sleep(0.05)
        (folder / "job.json").write_text(data, encoding="utf-8")


# 节点类型 → 界面阶段名（子串匹配，覆盖自定义节点名如 TextEncodeQwenImage21/SamplerCustomAdvanced）
def phase_for_class(ct):
    t = ct or ""
    if "CLIPLoader" in t: return "加载文本编码模型"
    if "TextEncode" in t: return "文本编码"
    if "LoraLoader" in t: return "LoRA加载"
    if "UNETLoader" in t or "CheckpointLoader" in t: return "加载生图模型"
    if "LoadImage" in t or "ImageScale" in t or "VAEEncode" in t: return "参考图准备"
    if "Sampler" in t: return "采样"
    if "VAEDecode" in t: return "VAE编码"
    if "SaveImage" in t: return "保存图片"
    return ""


def start_phase_watcher(folder, job, comfy_url, stop_evt, graph=None, client_id="dsh-studio", ready=None):
    """后台线程监听 ComfyUI /ws，把节点执行事件写成 job.json 的 phase/step。"""
    def run():
        try:
            import asyncio
            import websockets
        except Exception:
            if ready is not None:
                ready.set()
            return

        async def listen():
            # 必须与 POST /prompt 的 client_id 一致（ComfyUI 按 clientId 路由事件）
            ws_url = comfy_url.replace("http://", "ws://") + "/ws?clientId=" + str(client_id)
            async with websockets.connect(ws_url, max_size=None) as ws:
                if ready is not None:
                    ready.set()
                while not stop_evt.is_set():
                    try:
                        msg = await asyncio.wait_for(ws.recv(), timeout=1)
                    except asyncio.TimeoutError:
                        continue
                    except Exception:
                        break
                    try:
                        m = json.loads(msg)
                    except Exception:
                        continue
                    try:
                        typ = m.get("type")
                        if typ == "executing":
                            d = m.get("data") or {}
                            # 优先按节点 id 查工作流图拿类型名，事件自带 node_type 作兜底
                            ct = ""
                            if graph:
                                ct = (graph.get(str(d.get("node"))) or {}).get("class_type", "")
                            ct = ct or d.get("node_type") or ""
                            ph = phase_for_class(ct)
                            if ph:
                                job.update(phase=ph)
                                write_job(folder, job)
                        elif typ == "execution_cached":
                            job.update(cache_hit=True)
                            write_job(folder, job)
                        elif typ == "progress":
                            d = m.get("data") or {}
                            nid = d.get("node")
                            ct = ""
                            if graph and nid is not None:
                                ct = (graph.get(str(nid)) or {}).get("class_type", "")
                            if (not ct) or ("Sampler" in ct):
                                job.update(phase="采样", step=d.get("value"), sampling_steps=d.get("max"))
                                write_job(folder, job)
                        elif typ == "progress_state":
                            d = m.get("data") or {}
                            for nid, st in (d.get("nodes") or {}).items():
                                ct = ""
                                if graph:
                                    ct = (graph.get(str(nid)) or {}).get("class_type", "")
                                if "Sampler" in ct and st.get("max"):
                                    job.update(phase="采样", step=st.get("value"), sampling_steps=st.get("max"))
                                    write_job(folder, job)
                    except Exception:
                        pass

        try:
            asyncio.run(listen())
        except Exception:
            pass
        finally:
            if ready is not None:
                ready.set()

    t = threading.Thread(target=run, daemon=True)
    t.start()
    return t


def _library_source(root, img_id):
    """Resolve a direct asset-library reference token lib:<filename> to the output library file."""
    name = str(img_id)[4:]
    if not name or "/" in name or "\\" in name or ".." in name or Path(name).name != name:
        raise ValueError("参考图文件名无效: " + name)
    if Path(name).suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
        raise ValueError("参考图格式不支持: " + name)
    out_root = Path.home() / "Pictures"
    try:
        cfg = json.loads((root / "state" / "output-config.json").read_text(encoding="utf-8"))
        v = str(cfg.get("outputRoot") or "").strip()
        if v:
            out_root = Path(v)
    except Exception:
        pass
    src = out_root / "图片" / name
    if not src.is_file():
        raise ValueError("资产库参考图不存在: " + name)
    return src


def stage_image(root, comfy_root, img_id, label):
    """Find a gallery image by id (or asset-library filename), hash its bytes, and stage it as ComfyUI input/dsh/<sha>.png."""
    if str(img_id).startswith("lib:"):
        src = _library_source(root, img_id)
        if src.suffix.lower() == ".png":
            data = src.read_bytes()
        else:
            import io
            from PIL import Image
            with Image.open(src) as im:
                buf = io.BytesIO()
                im.convert("RGBA").save(buf, format="PNG")
                data = buf.getvalue()
        sha = hashlib.sha256(data).hexdigest()
        dest = comfy_root / "input" / "dsh"
        dest.mkdir(parents=True, exist_ok=True)
        dst = dest / (sha + ".png")
        if not dst.exists():
            dst.write_bytes(data)
        return sha
    src = None
    for base in (root / "images" / img_id, root / "assets" / "images" / img_id):
        if (base / "image.png").is_file():
            src = base / "image.png"
            break
    if not src:
        raise ValueError(label + "尚未生成完成或不存在: " + str(img_id))
    sha = hashlib.sha256(src.read_bytes()).hexdigest()
    dest = comfy_root / "input" / "dsh"
    dest.mkdir(parents=True, exist_ok=True)
    dst = dest / (sha + ".png")
    if not dst.exists():
        shutil.copyfile(src, dst)
    return sha


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--comfy", required=True)
    ap.add_argument("--comfy-root", required=True)
    ap.add_argument("--root", required=True)
    ap.add_argument("--id", required=True)
    a = ap.parse_args()
    root = Path(a.root)
    comfy_root = Path(a.comfy_root)
    folder = root / "images" / a.id
    job = json.loads((folder / "job.json").read_text(encoding="utf-8"))
    job.update(status="running", phase="running")
    write_job(folder, job)
    try:
        params = {
            k: job[k]
            for k in ("id", "prompt", "width", "height", "steps", "seed", "negative_prompt",
                      "guidance", "scheduler", "transparent", "checkpoint_path",
                      "vae_path", "text_encoder_path", "image_mode",
                      "reference_mode", "change_strength", "controlnet_strength")
            if k in job
        }
        src_ids = job.get("source_image_ids")
        src_id = job.get("source_image_id")
        if src_ids or src_id or job.get("mask_image_id") or job.get("controlnet_image_id"):
            job.update(needs_ref=True, phase="参考图准备")
            write_job(folder, job)
        if isinstance(src_ids, list) and src_ids:
            params["source_shas"] = [stage_image(root, comfy_root, sid, "参考图") for sid in src_ids]
        elif src_id:
            params["source_sha"] = stage_image(root, comfy_root, src_id, "参考图")
        if job.get("mask_image_id"):
            params["mask_sha"] = stage_image(root, comfy_root, job["mask_image_id"], "蒙版图")
        if job.get("controlnet_image_id"):
            params["control_sha"] = stage_image(root, comfy_root, job["controlnet_image_id"], "结构控制图")
        p = qw.normalize(params)
        lora_paths = job.get("lora_paths") or []
        if lora_paths:
            job.update(needs_lora=True, phase="LoRA准备")
            write_job(folder, job)
            ldir = comfy_root / "models" / "loras" / "dsh"
            ldir.mkdir(parents=True, exist_ok=True)
            loras = []
            for idx, lp in enumerate(lora_paths):
                srcp = Path(str(lp))
                if not srcp.is_file():
                    raise ValueError("LoRA 文件不存在: " + str(lp))
                h = hashlib.sha256(srcp.read_bytes()).hexdigest()
                dst = ldir / (h + ".safetensors")
                if not dst.exists():
                    shutil.copyfile(srcp, dst)
                scale = 1.0
                sc = job.get("lora_scales")
                if isinstance(sc, list) and idx < len(sc):
                    try:
                        scale = float(sc[idx])
                    except Exception:
                        scale = 1.0
                loras.append({"sha": h, "scale": scale})
            p["loras"] = loras
        g = qw.graph(p)
        # 等 ComfyUI 端口就绪再提交（冷启动/空闲卸载竞态），最多 60 秒
        for _ in range(30):
            try:
                http_json(a.comfy + "/system_stats", timeout=3)
                break
            except Exception:
                time.sleep(2)
        stop_evt = threading.Event()
        ready = threading.Event()
        client_id = "dsh-studio-" + str(job.get("id") or a.id)
        start_phase_watcher(folder, job, a.comfy, stop_evt, g, client_id, ready)
        ready.wait(5)
        res = http_json(a.comfy + "/prompt", {"prompt": g, "client_id": client_id})
        pid = res["prompt_id"]
        deadline = time.time() + 1200
        entry = None
        while time.time() < deadline:
            try:
                q = http_json(a.comfy + "/queue")
                pq = q.get("queue_info") or []
                for i, item in enumerate(pq):
                    if (item.get("prompt_id") or "") == pid:
                        job.update(queue_pos=i + 1)
                        write_job(folder, job)
                        break
            except Exception:
                pass
            entry = http_json(a.comfy + "/history/" + pid).get(pid)
            if entry:
                st = entry.get("status") or {}
                if st.get("completed") or st.get("status_str") == "error":
                    break
            time.sleep(1.5)
        stop_evt.set()
        if not entry:
            raise ValueError("等待 ComfyUI 超时")
        st = entry.get("status") or {}
        if st.get("status_str") == "error":
            raise ValueError("ComfyUI 工作流报错：" + json.dumps(st, ensure_ascii=False)[:400])
        imgs = ((entry.get("outputs") or {}).get("9") or {}).get("images") or []
        if not imgs:
            raise ValueError("ComfyUI 未返回图像")
        img = imgs[0]
        src_png = comfy_root / "output" / img.get("subfolder", "") / img["filename"]
        shutil.copyfile(src_png, folder / "image.png")
        job.update(
            status="complete",
            phase="complete",
            output=str(folder / "image.png"),
            elapsed_seconds=round(time.time() - float(job.get("started_at") or time.time()), 2),
        )
        write_job(folder, job)
    except Exception as exc:
        job.update(status="failed", phase="failed", error=str(exc), failed_stage=str(job.get("phase") or ""))
        write_job(folder, job)
        raise


if __name__ == "__main__":
    main()
