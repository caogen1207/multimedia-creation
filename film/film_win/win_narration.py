"""B-plan narration patch: keep H3 native audio as the master soundtrack.

All changes are monkey-patches applied by win_bridge.py after importing the
bundled modules. The bundled source files are NOT modified.

Design:
- narration text lives in shots[].narration (existing field); it is folded into
  the H3 prompt as an off-screen voice-over using the official three-field
  template, so H3 itself generates the spoken audio.
- materialize() stops stripping the original audio (-an removed).
- render_master() is replaced with a version that mixes each accepted shot's
  native audio into the master and normalizes loudness with the bundled
  loudnorm target (-14 LUFS), preserving QA meaning.
"""
import json
import subprocess
from pathlib import Path

from video_pipeline import qa as _vqa
from h3_pipeline import qa as _hqa

import shutil

# bridge is imported inside apply() so the caller can inject the fcntl shim
# into sys.modules first (win_bridge.py does this before importing this module).
_bridge = None

OFFSCREEN_TEMPLATE = """

integrated_multimodal_description:
[Shot 1] {visual}
(S1, off-screen) says: <d>[Chinese] {narration}</d>
overall_soundscape:
Gentle natural ambience matching the scene, no other speech.
non_diegetic_music:
N/A
"""


def _fold_narration_into_prompt(plan):
    """Fold each shot's narration into its H3 prompt as an off-screen line."""
    for shot in plan.get("shots") or []:
        line = str(shot.get("narration") or "").strip()
        if not line:
            continue
        visual = str(shot.get("prompt") or "").strip()
        shot["prompt"] = OFFSCREEN_TEMPLATE.format(visual=visual, narration=line)
    return plan


def _patch_project_for():
    original = _bridge.project_for

    def project_for(root, a):
        # narrations are consumed into prompts; clear them so bridge.narration()
        # (macOS /usr/bin/say) is a no-op. Deep-copy plan so the request ledger
        # keeps the original user text.
        import copy
        a = copy.deepcopy(a)
        for shot in a.get("shots") or []:
            shot.pop("narration", None)
        return original(root, a)

    _bridge.project_for = project_for


def _patch_materialize():
    """Keep native audio: re-mux the original audio into the trimmed edit.mp4."""
    original = _bridge.materialize

    def materialize(root, s, receipt, cfg):
        original(root, s, receipt, cfg)
        shot, sid, take = _bridge.assigned(s)
        directory = root / "素材" / "镜头版本" / take
        clip = directory / "edit.mp4"
        source = Path(receipt["path"])
        if not source.is_file():
            return
        # Probe for an audio stream on the source.
        info = _hqa.probe(source)
        if not _hqa.has_audio(info):
            return
        mixed = directory / "edit-with-audio.mp4"
        result = subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-i", str(clip), "-i", str(source),
                "-map", "0:v:0", "-map", "1:a:0",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                "-shortest", str(mixed),
            ],
            check=False, capture_output=True, text=True,
        )
        if result.returncode == 0 and mixed.is_file():
            mixed.replace(clip)
            # The bundled materialize() computed review_token from the audio-
            # stripped clip. We changed the bytes, so recompute the token and
            # the recorded edit_sha256 against the final clip, otherwise
            # review() rejects with "素材已变化".
            digest = _hqa.sha256_file(clip) if hasattr(_hqa, "sha256_file") else None
            if digest is None:
                import hashlib
                h = hashlib.sha256()
                with clip.open("rb") as handle:
                    for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                        h.update(chunk)
                digest = h.hexdigest()
            s.setdefault("review", {})["review_token"] = take + "-" + digest[:16]
            sidecar = directory / "source.json"
            if sidecar.is_file():
                try:
                    payload = json.loads(sidecar.read_text(encoding="utf-8"))
                    payload["edit_sha256"] = digest
                    sidecar.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
                except (OSError, ValueError):
                    pass

    _bridge.materialize = materialize


def _patch_clip_checks():
    """Allow H3 native audio on clips (intentional in B plan)."""
    original = _hqa.clip_checks

    def clip_checks(project):
        checks = original(project)
        for check in checks:
            if check.name == "source_audio" and check.status == "ERROR":
                check.status = "OK"
                check.detail = "H3原生音轨按B方案设计保留"
        return checks

    _hqa.clip_checks = clip_checks


def _render_master(project):
    """Master renderer that mixes each accepted shot's native audio."""
    if not shutil.which("ffmpeg"):
        raise _hqa.ProjectError("缺少 ffmpeg")
    output = project.data.get("output", {})
    clips_dir = project.path_for(output.get("clips_dir"))
    master = project.path_for(output.get("master"))
    if not clips_dir or not master:
        raise _hqa.ProjectError("output.clips_dir 或 output.master 未配置")
    order = list(project.data.get("timeline", {}).get("order") or [shot["id"] for shot in project.shots])
    shot_map = project.shot_map
    accepted_pairs = [(sid, _hqa.accepted_source_path(project, shot_map[sid])) for sid in order]
    unreviewed = [sid for sid, path in accepted_pairs if path is None]
    if unreviewed:
        raise _hqa.ProjectError("未审镜头禁止渲染：" + ", ".join(unreviewed))
    paths = [path for _, path in accepted_pairs]
    missing = [str(p) for p in paths if not p.is_file()]
    if missing:
        raise _hqa.ProjectError("缺少镜头：" + "\n".join(missing))
    transition = float(project.data.get("timeline", {}).get("transition_seconds", 0.16))
    durations = [float(_hqa.probe(p)["format"]["duration"]) for p in paths]
    width = int(output.get("width", 1920))
    height = int(output.get("height", 1080))
    fps = int(output.get("fps", 24))
    audio = project.data.get("audio", {})
    delivery_true_peak = float(audio.get("true_peak_dbtp", -1.0))
    render_true_peak = float(audio.get("render_true_peak_dbtp", delivery_true_peak - 0.3))

    args = ["ffmpeg", "-hide_banner", "-y"]
    for p in paths:
        args += ["-i", str(p)]
    filters = []
    for index, duration in enumerate(durations):
        filters.append(
            f"[{index}:v]fps={fps},scale={width}:{height}:force_original_aspect_ratio=increase:"
            f"flags=lanczos,crop={width}:{height},setsar=1,trim=duration={duration:.6f},"
            f"setpts=PTS-STARTPTS[v{index}]"
        )
    previous = "v0"
    if transition == 0 and len(paths) > 1:
        filters.append("".join(f"[v{i}]" for i in range(len(paths))) + f"concat=n={len(paths)}:v=1:a=0[cut]")
        previous = "cut"
    else:
        offset = durations[0] - transition
        for index in range(1, len(paths)):
            out = f"x{index}"
            filters.append(
                f"[{previous}][v{index}]xfade=transition=fade:duration={transition:.3f}:"
                f"offset={offset:.6f}[{out}]"
            )
            previous = out
            offset += durations[index] - transition
    total = sum(durations) - transition * max(0, len(durations) - 1)
    filters.append(f"[{previous}]fps={fps}[finalv]")

    # Mix every shot's native audio (B plan).
    audio_labels = []
    offset_ms = 0
    for index in range(len(paths)):
        label = f"a{index}"
        info = _hqa.probe(paths[index])
        if _hqa.has_audio(info):
            # Place this shot's native audio at its position on the timeline;
            # without adelay, amix overlaps all clips at t=0 and the master
            # soundtrack collapses to ~one shot length.
            filters.append(
                f"[{index}:a]aresample=48000,atrim=duration={durations[index]:.6f},"
                f"asetpts=PTS-STARTPTS,adelay={offset_ms}|{offset_ms}[{label}]"
            )
        else:
            filters.append(
                f"anullsrc=r=48000:cl=stereo,atrim=duration={durations[index]:.6f},"
                f"adelay={offset_ms}|{offset_ms}[{label}]"
            )
        audio_labels.append(f"[{label}]")
        offset_ms += int(durations[index] * 1000)
    filters.append(
        "".join(audio_labels)
        + f"amix=inputs={len(audio_labels)}:duration=longest:normalize=0,"
        + f"atrim=duration={total:.6f},"
        + f"loudnorm=I={float(audio.get('master_lufs', -14))}:TP={render_true_peak}:LRA=7[aout]"
    )
    master.parent.mkdir(parents=True, exist_ok=True)
    args += [
        "-filter_complex", ";".join(filters),
        "-map", "[finalv]", "-map", "[aout]", "-t", f"{total:.6f}",
        "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-movflags", "+faststart", str(master),
    ]
    result = subprocess.run(args, check=False)
    if result.returncode != 0:
        raise _hqa.ProjectError("FFmpeg母版渲染失败")
    return master


def apply():
    """Apply all B-plan monkey-patches. Idempotent."""
    global _bridge
    import bridge as _bridge_module
    _bridge = _bridge_module
    # B plan: narration is baked into the H3 prompt and comes back as native
    # audio. Never call the bundled macOS /usr/bin/say narration() path.
    _bridge.narration = lambda root, s, project, cfg: None
    _patch_project_for()
    _patch_materialize()
    _patch_clip_checks()
    _hqa.render_master = _render_master
    _vqa.legacy_render_master = _render_master
    # Fold narration into prompts at plan-resolution time (bridge.run 'create'
    # calls resolve_plan before project_for; patch that too).
    original_resolve = _bridge.resolve_plan

    def resolve_plan(cfg, root, request):
        return original_resolve(cfg, root, _fold_narration_into_prompt(request))

    _bridge.resolve_plan = resolve_plan
