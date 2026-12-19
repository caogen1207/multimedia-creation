#!/usr/bin/env python3
"""edge-tts 语音合成：文本 -> mp3。语音合成页(N27)最小可运行版后端。

用法:
  python voice_tts.py "要朗读的文字" --out 输出.mp3 [--voice zh-CN-XiaoxiaoNeural] [--rate +0%]

依赖: edge_tts 7.4.2（本机 ComfyUI Python 已装）。不播放，只落盘。
"""
import argparse
import asyncio
import sys

try:
    import edge_tts
except ImportError:
    sys.stderr.write("缺少 edge_tts，请用 D:\\AI\\ComfyUI-aki-v3\\python\\python.exe 运行\n")
    raise


async def _synthesize(text: str, voice: str, rate: str, out: str) -> None:
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    await communicate.save(out)


def main() -> None:
    parser = argparse.ArgumentParser(description="edge-tts 文本转语音")
    parser.add_argument("text", help="要朗读的文字")
    parser.add_argument("--out", required=True, help="输出 mp3 路径")
    parser.add_argument("--voice", default="zh-CN-XiaoxiaoNeural", help="音色，默认小晓")
    parser.add_argument("--rate", default="+0%", help="语速，如 -20%% / +50%%")
    args = parser.parse_args()

    if not args.text.strip():
        sys.stderr.write("文本为空\n")
        sys.exit(2)

    asyncio.run(_synthesize(args.text.strip(), args.voice, args.rate, args.out))
    sys.stdout.write("OK " + args.out + "\n")


if __name__ == "__main__":
    main()
