"""Test the installer rendering and real shell locking with fake Compose."""
import fcntl
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HELPER = ROOT / "deploy/run-ai-maintenance.sh"


class AiTimerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "deploy").mkdir()
        (self.root / "backups").mkdir()
        for name in (".env.production", "docker-compose.prod.yml"):
            (self.root / name).touch()
        (self.root / "deploy/compose.sh").write_text(
            """#!/bin/bash
set -eu
printf '%s\\n' "$*" >> commands
case "$*" in
  'ps --status running -q app') [[ ${OFFLINE:-} != app ]] && echo app-id || true ;;
  'ps --status running -q db') [[ ${OFFLINE:-} != db ]] && echo db-id || true ;;
  *' run '*)
    # Check both locks really are held while the container runs.
    if flock -n .deploy.lock true || flock -n backups/backup.lock true; then exit 99; fi
    cat > limits
    exit "${RUN_EXIT:-0}" ;;
  *) exit 98 ;;
esac
"""
        )

    def run_helper(self, *args, **env):
        return subprocess.run(
            ["bash", str(HELPER), *args], cwd=self.root,
            env=dict(os.environ, **env), text=True, capture_output=True,
        )

    def test_render_without_installing(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run(
                ["bash", str(ROOT / "deploy/install-ai-timer.sh"), "--render", tmp],
                cwd=self.root, capture_output=True, text=True,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            timer = (Path(tmp) / "nren-ai-maintenance.timer").read_text()
            service = (Path(tmp) / "nren-ai-maintenance.service").read_text()
            self.assertIn("OnCalendar=*-*-* 21:17:00 UTC", timer)
            self.assertIn("Persistent=true", timer)
            self.assertIn("Type=oneshot", service)
            self.assertIn("ExecStart=/usr/local/sbin/nren-ai-maintenance", service)
            self.assertIn(f"WorkingDirectory={self.root}", service)
            self.assertIn("nren-backup.service nren-news.service", service)

    def test_run_maintenance_with_limits_and_locks(self):
        result = self.run_helper()
        self.assertEqual(result.returncode, 0, result.stderr)
        commands = (self.root / "commands").read_text()
        self.assertIn("run --rm --no-deps --pull never -T", commands)
        self.assertIn("timeout -k 10 300 node --import tsx scripts/assistant/maintain.ts", commands)
        self.assertIn("mem_limit: 192m", (self.root / "limits").read_text())
        self.assertIn("cpus: 0.5", (self.root / "limits").read_text())
        for file in (".deploy.lock", "backups/backup.lock"):
            with (self.root / file).open("a") as handle:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_bootstrap_index_uses_same_locks(self):
        result = self.run_helper("--index")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("scripts/assistant/index.ts", (self.root / "commands").read_text())
        self.assertNotIn("maintain.ts", (self.root / "commands").read_text())

    def test_defers_on_each_busy_lock(self):
        for file in (".deploy.lock", "backups/backup.lock"):
            with self.subTest(file=file), (self.root / file).open("a") as handle:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                result = self.run_helper()
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn("deferred", result.stdout)
                self.assertEqual(self.run_helper("--index").returncode, 75)
                self.assertFalse((self.root / "commands").exists())

    def test_defers_on_review_marker(self):
        (self.root / ".deploy-review-required").touch()
        self.assertEqual(self.run_helper().returncode, 0)
        self.assertEqual(self.run_helper("--index").returncode, 75)
        self.assertFalse((self.root / "commands").exists())

    def test_offline_services_never_launch_ops(self):
        for service in ("app", "db"):
            with self.subTest(service=service):
                result = self.run_helper(OFFLINE=service)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn("offline", result.stdout)
                self.assertNotIn("run --rm", (self.root / "commands").read_text())
                self.assertEqual(self.run_helper("--index", OFFLINE=service).returncode, 75)

    def test_failure_exit_propagates(self):
        result = self.run_helper(RUN_EXIT="42")
        self.assertEqual(result.returncode, 42)
        self.assertNotIn("completed", result.stdout)

    def test_invalid_arguments_and_missing_config_fail(self):
        self.assertEqual(self.run_helper("--unknown").returncode, 64)
        (self.root / ".env.production").unlink()
        self.assertNotEqual(self.run_helper().returncode, 0)
        self.assertFalse((self.root / "commands").exists())


if __name__ == "__main__":
    unittest.main()
