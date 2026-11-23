"""Owned, disposable production-image sandbox; never connects to the live database."""

import argparse
import json
import os
import secrets
import socket
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
LOCAL = ROOT / "UI/.local/uxagent/sandbox"
NETWORK = "navortal-uxagent-test"
OWNER = "navortal.uxagent.owner"
CONTAINERS = [
    "navortal-uxagent-ui",
    "navortal-uxagent-api",
    "navortal-uxagent-db",
    "navortal-uxagent-fixture",
]
BASE = "http://127.0.0.1:3115"
API = "http://127.0.0.1:5195"
FIXTURE_API = "http://127.0.0.1:5196"


def docker(*args, **kwargs):
    return subprocess.run(
        ["docker", *args], check=True, capture_output=True, text=True, **kwargs
    ).stdout.strip()


def wait_ready(url):
    for _ in range(40):
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                if response.status == 200:
                    return
        except (OSError, urllib.error.HTTPError):
            pass
        time.sleep(1)
    raise RuntimeError(f"Sandbox did not become ready: {url}")


def verify_owned():
    for name in CONTAINERS:
        result = subprocess.run(
            [
                "docker",
                "inspect",
                name,
                "--format",
                '{{index .Config.Labels "' + OWNER + '"}}',
            ],
            check=False,
            capture_output=True,
            text=True,
        )
        if result.returncode == 0 and result.stdout.strip() != str(ROOT):
            raise RuntimeError(
                f"Refusing to use a container without this sandbox's owner label: {name}"
            )


def start():
    verify_owned()
    if LOCAL.joinpath("ready.json").exists():
        wait_ready(API + "/health/ready")
        wait_ready(BASE + "/login")
        return
    for port in [3115, 5195, 5196]:
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) == 0:
                raise RuntimeError(
                    f"Port {port} is in use; no existing process was stopped"
                )
    LOCAL.mkdir(parents=True, exist_ok=True)
    os.chmod(LOCAL, 0o700)
    env = LOCAL / "api.env"
    env.write_text(
        "ConnectionStrings__Planner=Host=navortal-uxagent-db;Database=uxagent;Username=postgres\n"
        "Jwt__SigningKey="
        + secrets.token_hex(48)
        + "\nASPNETCORE_ENVIRONMENT=Testing\n"
        "Jobs__Enabled=false\nSmtp__Enabled=false\nPush__Enabled=false\nFirebase__Enabled=false\n"
        "Google__Enabled=false\nLogging__LogLevel__Default=Warning\n"
    )
    env.chmod(0o600)
    docker("network", "create", "--label", f"{OWNER}={ROOT}", NETWORK)
    docker(
        "run",
        "-d",
        "--name",
        CONTAINERS[2],
        "--label",
        f"{OWNER}={ROOT}",
        "--network",
        NETWORK,
        "--tmpfs",
        "/var/lib/postgresql",
        "-e",
        "POSTGRES_HOST_AUTH_METHOD=trust",
        "-e",
        "POSTGRES_DB=uxagent",
        "postgres:18.6",
    )
    for _ in range(30):
        ready = subprocess.run(
            ["docker", "exec", CONTAINERS[2], "pg_isready", "-U", "postgres"],
            check=False,
            capture_output=True,
        )
        if ready.returncode == 0:
            break
        time.sleep(1)
    docker(
        "run",
        "--rm",
        "--network",
        NETWORK,
        "--env-file",
        str(env),
        "--entrypoint",
        "dotnet",
        "navortal-migrate:latest",
        "ef",
        "database",
        "update",
        "--project",
        "src/Adhd.Infrastructure",
        "--startup-project",
        "src/Adhd.Api",
        "--configuration",
        "Release",
        "--no-build",
    )
    docker(
        "run",
        "-d",
        "--name",
        CONTAINERS[1],
        "--label",
        f"{OWNER}={ROOT}",
        "--network",
        NETWORK,
        "--network-alias",
        "api",
        "--env-file",
        str(env),
        "-p",
        "127.0.0.1:5195:8080",
        "navortal-api:latest",
    )
    wait_ready(API + "/health/ready")
    docker(
        "run",
        "-d",
        "--name",
        CONTAINERS[3],
        "--label",
        f"{OWNER}={ROOT}",
        "--network",
        NETWORK,
        "--env-file",
        str(env),
        "-e",
        "AuthRateLimit__PermitLimit=100000",
        "-p",
        "127.0.0.1:5196:8080",
        "navortal-api:latest",
    )
    wait_ready(FIXTURE_API + "/health/ready")
    docker(
        "run",
        "-d",
        "--name",
        CONTAINERS[0],
        "--label",
        f"{OWNER}={ROOT}",
        "--network",
        NETWORK,
        "-e",
        "API_ORIGIN=http://api:8080",
        "-e",
        "SITE_URL=https://www.navortal.com.tr",
        "-e",
        "SITE_INDEXING=true",
        "-p",
        "127.0.0.1:3115:3100",
        "navortal-ui:latest",
    )
    wait_ready(BASE + "/login")
    manifest = {
        "ui": BASE,
        "api": API,
        "fixtureApi": FIXTURE_API,
        "owner": str(ROOT),
        "images": {
            name: docker("inspect", name, "--format", "{{.Image}}")
            for name in CONTAINERS[:2]
        },
    }
    (LOCAL / "ready.json").write_text(json.dumps(manifest, indent=2))
    print("Owned UX sandbox ready:", BASE)


def stop():
    verify_owned()
    for name in CONTAINERS:
        subprocess.run(
            ["docker", "rm", "-f", name],
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    network = subprocess.run(
        [
            "docker",
            "network",
            "inspect",
            NETWORK,
            "--format",
            '{{index .Labels "' + OWNER + '"}}',
        ],
        check=False,
        capture_output=True,
        text=True,
    )
    if network.returncode == 0:
        if network.stdout.strip() != str(ROOT):
            raise RuntimeError("Refusing to remove an unrelated network")
        docker("network", "rm", NETWORK)
    for name in ["ready.json", "api.env"]:
        (LOCAL / name).unlink(missing_ok=True)
    print("Owned UX sandbox stopped; disposable test data removed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["start", "stop"])
    args = parser.parse_args()
    start() if args.command == "start" else stop()
