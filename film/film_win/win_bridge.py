"""Windows bridge shim for the bundled H3 film bridge.

The bundled bridge.py and characters.py use POSIX fcntl.flock on a file object
opened via ``(path).open("a")``. Windows has no fcntl, so we inject a compatible
module into sys.modules BEFORE importing the bundled bridge. It provides a real
exclusive lock using msvcrt against the lock file's own descriptor.

The bundled files are NOT modified: this shim is referenced via the ``bridge``
field of h3-video/film.json, so plugin upgrades leave it intact.
"""
import json
import msvcrt
import os
import sys
import types
from pathlib import Path

LOCK_SH = 1
LOCK_EX = 2
LOCK_NB = 4
LOCK_UN = 8

# Track which fd currently holds our byte lock so LOCK_UN can release it.
_HELD = set()


def _fd_of(lock):
    if isinstance(lock, int):
        return lock
    fileno = getattr(lock, "fileno", None)
    if callable(fileno):
        return fileno()
    raise TypeError("Windows flock: 需要文件对象或文件描述符")


def flock(lock, operation):
    fd = _fd_of(lock)
    blocking = not (operation & LOCK_NB)
    if operation & LOCK_UN:
        if fd in _HELD:
            try:
                os.lseek(fd, 0, os.SEEK_SET)
                msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
            finally:
                _HELD.discard(fd)
        return None
    # Acquire a real OS-level exclusive byte lock at offset 0.
    mode = msvcrt.LK_LOCK if blocking else msvcrt.LK_NBLCK
    os.lseek(fd, 0, os.SEEK_SET)
    msvcrt.locking(fd, mode, 1)
    _HELD.add(fd)
    return None


def lockf(lock, operation, length=0, start=0, whence=0):
    # close() semantics: 0=unlock, 2=lock. Map onto flock.
    if operation == 0:
        return flock(lock, LOCK_UN)
    return flock(lock, LOCK_EX | (LOCK_NB if operation & 4 else 0))


_fcntl = types.ModuleType("fcntl")
_fcntl.flock = flock
_fcntl.lockf = lockf
_fcntl.LOCK_SH = LOCK_SH
_fcntl.LOCK_EX = LOCK_EX
_fcntl.LOCK_NB = LOCK_NB
_fcntl.LOCK_UN = LOCK_UN
sys.modules["fcntl"] = _fcntl

FILM_DIR = str(Path(__file__).resolve().parent.parent)
if FILM_DIR not in sys.path:
    sys.path.insert(0, FILM_DIR)

import bridge as _bridge  # noqa: E402

# BUG WORKAROUND: the bundled bridge.py declares DIMS["480"] = (864, 480) but
# the tela/H3 engine actually emits 832x480 (turbo480). This mismatch is
# cross-platform, not Windows-specific; it breaks materialize()'s dimension
# check. Patch only the 480 entry here at the shim layer — bundled files stay
# untouched. 768 is also mismatched (engine 1312x736 vs bundled 1344x768), but
# we leave it as a documented finding until a 768 film is actually attempted.
_bridge.DIMS["480"] = (832, 480)

# B-plan narration patches: keep H3 native audio, off-screen voice-over in prompt.
try:
    import win_narration
    win_narration.apply()
except Exception as _narration_error:  # do not break the non-narration path
    print("win_narration patch skipped: " + str(_narration_error), file=sys.stderr)


def main():
    # Node writes UTF-8 bytes to stdin; Windows Python otherwise decodes with
    # the local ANSI code page (cp936), corrupting Chinese purpose/prompt.
    try:
        sys.stdin.reconfigure(encoding="utf-8")
        sys.stdout.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass
    config_path = Path(sys.argv[1])
    op = sys.argv[2]
    config = json.loads(config_path.read_text(encoding="utf-8"))
    payload = json.load(sys.stdin)
    result = _bridge.run(config, op, payload)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
