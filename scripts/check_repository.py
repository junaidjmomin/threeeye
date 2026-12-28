"""Lightweight working-tree hygiene guard; not a history or publication audit."""

from pathlib import Path, PurePosixPath
import re
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
TOKEN = re.compile(
    rb"(?:app-sk-[A-Za-z0-9_.-]{15,}|gsk_[A-Za-z0-9_]{20,}|"
    rb"sk-proj-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|"
    rb"github_pat_[A-Za-z0-9_]{30,}|pcsk_[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16})"
)
PRIVATE_KEY = re.compile(rb"-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----")
GENERATED_PARTS = {
    "node_modules", ".venv", "venv", "__pycache__", ".pytest_cache",
    ".ruff_cache", ".cache", "dist", "build", "coverage", "htmlcov",
    "playwright-report", "test-results", ".playwright", ".claude", ".codex",
    ".chrome-profile", ".browser-profile", "browser-profiles", "chrome-user-data",
    "user-data-dir",
}


def forbidden_path(path: str) -> bool:
    parts = PurePosixPath(path).parts
    filename = parts[-1].lower()
    environment = (
        filename == ".env" or filename.startswith(".env.") or filename.endswith(".env")
    )
    example = filename.endswith(".example")
    local_data = bool(re.search(r"\.(?:db|sqlite3?)(?:-.*)?$", filename))
    return (
        (environment and not example)
        or local_data
        or filename.endswith((".pem", ".key", ".pyc", ".tsbuildinfo", ".har", ".trace"))
        or filename in {".mcp.json", ".gitmodules", ".coverage", "coverage.xml"}
        or any(part.lower() in GENERATED_PARTS for part in parts)
    )


def credential_signature(content: bytes) -> bool:
    return bool(TOKEN.search(content) or PRIVATE_KEY.search(content))


def main() -> int:
    # Include new nonignored files locally; ignored machine state is out of scope.
    result = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
        cwd=ROOT, capture_output=True, check=False,
    )
    if result.returncode:
        print("FAIL: unable to enumerate repository files with git")
        return 1

    paths = sorted(set(result.stdout.decode("utf-8").split("\0")) - {""})
    failures = []
    checked = 0
    for relative in paths:
        if forbidden_path(relative):
            failures.append((relative, "local configuration, data, or generated files must not be tracked"))
            continue
        file = ROOT / relative
        if file.is_symlink() or not file.is_file():
            failures.append((relative, "expected a regular repository file"))
            continue
        try:
            content = file.read_bytes()
        except OSError:
            failures.append((relative, "unable to read file"))
            continue
        checked += 1
        if credential_signature(content):
            failures.append((relative, "credential signature detected; values withheld"))

    for path, reason in failures:
        print(f"FAIL: {path}: {reason}")
    print(f"Repository hygiene: {checked} files checked; {len(failures)} findings.")
    print("Checks current files only; not exhaustive secret detection or a Git history audit.")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
