"""Install the pinned upstream tool in UI/.local without changing Navortal dependencies."""

import hashlib
import io
import json
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

UI = Path(__file__).resolve().parents[2]
LOCAL = UI / ".local/uxagent"
REVISION = "4d3b1f1c1fef93c5e2ea7d104153ea164ba1acbd"
UV_VERSION = "0.13.9"


def setup():
    LOCAL.mkdir(parents=True, exist_ok=True)
    upstream = LOCAL / "upstream"
    if not upstream.exists():
        subprocess.run(
            ["git", "clone", "https://github.com/neuhai/UXAgent.git", str(upstream)],
            check=True,
        )
        subprocess.run(
            ["git", "-C", str(upstream), "checkout", "--detach", REVISION], check=True
        )
    actual = subprocess.check_output(
        ["git", "-C", str(upstream), "rev-parse", "HEAD"], text=True
    ).strip()
    if actual != REVISION:
        raise RuntimeError(
            "Upstream revision differs from the reviewed pin; checkout left untouched"
        )
    uv = LOCAL / "bin/uv"
    if not uv.exists():
        metadata = json.load(
            urllib.request.urlopen(
                f"https://pypi.org/pypi/uv/{UV_VERSION}/json", timeout=30
            )
        )
        wheel = next(
            x
            for x in metadata["urls"]
            if x["filename"].endswith("manylinux_2_17_x86_64.manylinux2014_x86_64.whl")
        )
        data = urllib.request.urlopen(wheel["url"], timeout=60).read()
        if hashlib.sha256(data).hexdigest() != wheel["digests"]["sha256"]:
            raise RuntimeError("uv package checksum mismatch")
        uv.parent.mkdir(exist_ok=True)
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            member = next(x for x in archive.namelist() if x.endswith("/uv"))
            uv.write_bytes(archive.read(member))
        uv.chmod(0o755)
    import os

    env = {
        **os.environ,
        "UV_CACHE_DIR": str(LOCAL / "uv-cache"),
        "UV_PYTHON_DOWNLOADS": "never",
    }
    subprocess.run(
        [str(uv), "sync", "--frozen", "--no-dev", "--python", sys.executable],
        cwd=upstream,
        env=env,
        check=True,
    )
    subprocess.run(
        [
            str(uv),
            "pip",
            "install",
            "--python",
            str(upstream / ".venv/bin/python"),
            "fastembed==0.9.1",
        ],
        env=env,
        check=True,
    )
    print(
        "UXAgent installed. Codex must be signed in with ChatGPT; no API key is used."
    )


if __name__ == "__main__":
    setup()
