"""UTF-8-safe driver for local Windows film testing.

Usage: python _run.py <config.json> <payload.json> <op>
Reads config and payload as UTF-8 files (avoids Windows stdin encoding issues),
injects the fcntl shim via win_bridge, and calls the bundled bridge.run().
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FILM_DIR = str(HERE.parent)
if FILM_DIR not in sys.path:
    sys.path.insert(0, FILM_DIR)

import win_bridge  # noqa: E402  (injects fcntl shim, imports bridge)

config = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
payload = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
op = sys.argv[3]
result = win_bridge._bridge.run(config, op, payload)
print(json.dumps(result, ensure_ascii=False))
