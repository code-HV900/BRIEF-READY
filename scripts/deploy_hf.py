"""Deploy BriefReady to a Hugging Face Space (Docker SDK, free CPU hardware).

Usage (from the repo root):
    backend/.venv/bin/pip install -e "backend[deploy]"
    backend/.venv/bin/python scripts/deploy_hf.py [--space USER/briefready] [--public]

Needs HF_TOKEN (a Hugging Face token with write access) in the environment or in backend/.env.
What it does:
1. Creates the Space if needed (private unless --public).
2. Stores the LLM keys from backend/.env as Space *secrets* and the model names as variables.
   Keys are never printed and never uploaded as files.
3. Uploads the files git would commit (tracked + untracked, minus .gitignore), never .env files,
   and refuses to upload if any staged file contains a key value. The Space mirrors the upload.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT / "backend" / ".env"

SECRETS = ("GEMINI_API_KEY", "GROQ_API_KEY")
VARIABLES = (
    "GEMINI_MODEL",
    "GROQ_MODEL",
    "GROQ_REASONING_EFFORT",
    "LLM_PROVIDER_ORDER",
    "LLM_TEMPERATURE",
)
EXCLUDE_PREFIXES = ("docs/plan/", "eval/reports/", "frontend/test-results/")

SPACE_HEADER = """---
title: BriefReady
emoji: 📋
colorFrom: gray
colorTo: green
sdk: docker
app_port: 7860
pinned: false
short_description: Turn one vague client request into an evidence-backed brief.
---

"""


def files_to_upload() -> list[str]:
    out = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.splitlines()
    keep = []
    for f in out:
        name = Path(f).name
        if name == ".env" or (name.endswith(".env") and name != ".env.example"):
            continue
        if f.startswith(EXCLUDE_PREFIXES) or not (ROOT / f).is_file():
            continue
        keep.append(f)
    return keep


def stage(files: list[str], target: Path, secrets: list[str]) -> None:
    for f in files:
        dest = target / f
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / f, dest)
        data = dest.read_bytes()
        for value in secrets:
            if value.encode() in data:
                raise SystemExit(f"Refusing to deploy: {f} contains a secret value.")
    readme = target / "README.md"
    readme.write_text(
        SPACE_HEADER + readme.read_text(encoding="utf-8"), encoding="utf-8"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--space", help="USER/NAME (default: <your user>/briefready)")
    parser.add_argument(
        "--public", action="store_true", help="anyone with the link can use it"
    )
    args = parser.parse_args()

    try:
        from huggingface_hub import HfApi
    except ImportError as exc:
        hint = 'Install the deploy extra: backend/.venv/bin/pip install -e "backend[deploy]"'
        raise SystemExit(hint) from exc

    env = (
        {k: v for k, v in dotenv_values(ENV_FILE).items() if v}
        if ENV_FILE.exists()
        else {}
    )
    token = os.environ.get("HF_TOKEN") or env.get("HF_TOKEN")
    if not token:
        raise SystemExit(
            "Set HF_TOKEN (a write token from huggingface.co/settings/tokens)."
        )
    api = HfApi(token=token)
    user = api.whoami()["name"]
    space = args.space or f"{user}/briefready"

    api.create_repo(
        space,
        repo_type="space",
        space_sdk="docker",
        private=not args.public,
        exist_ok=True,
    )
    api.update_repo_settings(space, repo_type="space", private=not args.public)
    for name in SECRETS:
        value = (env.get(name) or "").split("#", 1)[0].strip()
        if value:
            api.add_space_secret(space, name, value)
            print(f"secret set: {name}")
    for name in VARIABLES:
        value = (env.get(name) or "").split("#", 1)[0].strip()
        if value:
            api.add_space_variable(space, name, value)
            print(f"variable set: {name}={value}")

    secret_values = [
        (env.get(n) or "").split("#", 1)[0].strip() for n in (*SECRETS, "HF_TOKEN")
    ]
    files = files_to_upload()
    with tempfile.TemporaryDirectory() as tmp:
        stage(files, Path(tmp), [v for v in secret_values if len(v) >= 8] + [token])
        api.upload_folder(
            folder_path=tmp,
            repo_id=space,
            repo_type="space",
            delete_patterns="*",  # mirror: files removed locally disappear from the Space
            commit_message="Deploy BriefReady",
        )
    owner, name = space.split("/")
    print(f"uploaded {len(files)} files")
    print(f"Space:  https://huggingface.co/spaces/{space}")
    print(f"App:    https://{owner.lower()}-{name.lower().replace('_', '-')}.hf.space")
    print(
        "Visibility:", "public" if args.public else "private (only you, when logged in)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
