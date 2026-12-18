# Stand-in for a terminal tab: a pseudo-terminal owned by this test. Python plays
# "claude", runs the mod's real shell scripts as its child, and reads the bytes.
import os, pty, re, subprocess, sys, pathlib, select

src = (pathlib.Path(__file__).parent.parent / "hooks" / "scripts.ts").read_text()
S = {m[0]: m[1] for m in re.findall(r"export const (\w+) = String\.raw`(.*?)`", src, re.S)}

def inside():
    run = lambda argv: subprocess.run(argv, capture_output=True, text=True, stdin=subprocess.DEVNULL, start_new_session=True)
    tty = run(["/bin/sh", "-c", S["FIND_TTY"]]).stdout
    assert "/dev/" + tty == os.ttyname(1), ("found", tty, "real", os.ttyname(1))
    for tint in ["0a/22/11", "2c/23/00", "1a/07/07", "reset"]:
        r = run(["/bin/sh", "-c", S["WRITE_OSC"], "tint", "/dev/" + tty, tint])
        assert r.returncode == 0, r.stderr
    print("TTY=" + tty, flush=True)

if len(sys.argv) > 1:
    inside(); sys.exit(0)

pid, fd = pty.fork()
if pid == 0:
    os.execv(sys.executable, [sys.executable, __file__, "inside"])
out = b""
while True:
    if not select.select([fd], [], [], 20)[0]: break
    try: got = os.read(fd, 4096)
    except OSError: break
    if not got: break
    out += got
status = os.waitpid(pid, 0)[1]
want = b"\x1b]11;rgb:0a/22/11\x07\x1b]11;rgb:2c/23/00\x07\x1b]11;rgb:1a/07/07\x07\x1b]111\x07"
print(repr(out))
assert status == 0 and want in out, "FAIL"
print("PASS: found its own tty and wrote the four codes to it")
