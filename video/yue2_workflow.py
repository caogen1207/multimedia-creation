"""Build a ComfyUI API-format prompt for YuE2 text-to-music.

Minimal chain (文生音乐, no reference audio / no cover line):
  CheckpointLoaderSimple -> (MODEL, CLIP, VAE)
  YuE2GenerateMusic(clip, style, lyrics, seed, mode='off', max_duration)
      -> (conditioning, seconds)
  EmptyYuE2LatentAudio(seconds) -> latent
  KSampler(model, positive/negative conditioning, latent) -> latent
  VAEDecodeAudio(latent, vae) -> audio
  SaveAudioAdvanced(audio, filename_prefix, 'flac') -> file on disk

The 22-node Aiden UI workflow was read-only surveyed; this module builds an
equivalent, clean API graph directly from the node schemas in
comfy_extras/nodes_yue2.py so we never depend on the front-end converter.
"""

import copy

CKPT = "yue2_3b_int8_convrot.safetensors"


def build_prompt(style, lyrics, max_duration=30.0, seed=1,
                 steps=32, sampler="dpm_2", scheduler="sgm_uniform",
                 filename_prefix="music/YuE2", fmt="flac"):
    """Return a ComfyUI /prompt API graph dict."""
    prompt = {
        "1": {
            "class_type": "CheckpointLoaderSimple",
            "inputs": {"ckpt_name": CKPT},
        },
        "2": {
            "class_type": "YuE2GenerateMusic",
            "inputs": {
                "clip": ["1", 1],
                "style": style or "",
                "lyrics": lyrics or "",
                "abc": "",                 # empty -> node switches to off mode internally
                "seed": int(seed),
                "mode": "full",            # schema only accepts full/melody; abc="" forces off mode at execute time
                "max_duration": float(max_duration),
                "temperature": 1.0,
                "top_p": 0.95,
                "top_k": 100,
                "repetition_penalty": 1.2,
            },
        },
        "3": {
            "class_type": "EmptyYuE2LatentAudio",
            "inputs": {
                "seconds": ["2", 1],       # use the exact seconds YuE2 produced
                "batch_size": 1,
            },
        },
        "4": {
            "class_type": "KSampler",
            "inputs": {
                "model": ["1", 0],
                "seed": int(seed),
                "steps": int(steps),
                "cfg": 1.0,
                "sampler_name": sampler,
                "scheduler": scheduler,
                "positive": ["2", 0],
                "negative": ["2", 0],
                "latent_image": ["3", 0],
                "denoise": 1.0,
            },
        },
        "5": {
            "class_type": "VAEDecodeAudio",
            "inputs": {"samples": ["4", 0], "vae": ["1", 2]},
        },
        "6": {
            "class_type": "SaveAudioAdvanced",
            "inputs": {
                "audio": ["5", 0],
                "filename_prefix": filename_prefix,
                "format": fmt,
            },
        },
    }
    return prompt


if __name__ == "__main__":
    import json
    import sys
    style = sys.argv[1] if len(sys.argv) > 1 else "Mandarin Chinese, gentle folk pop, warm female voice, acoustic guitar, 78 BPM"
    lyrics = sys.argv[2] if len(sys.argv) > 2 else "[Verse]\n窗外的月光 落在旧桌上\n一句问候 穿过岁月长\n[Chorus]\n回家吧 风轻轻吹\n梦里那条路 通向你的美"
    print(json.dumps(build_prompt(style, lyrics, max_duration=15), ensure_ascii=False, indent=2))
