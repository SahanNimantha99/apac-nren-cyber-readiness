"""Exercise CI orchestration with fake build/database/browser/Docker boundaries."""
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class AiCiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.log = self.directory / "commands"
        stub = """#!/usr/bin/env bash
set -eu
name=${0##*/}
printf '%s %s\\n' "$name" "$*" >> "$COMMAND_LOG"
if [[ "$name" == node && ${1:-} == -e ]]; then
  exec "$REAL_NODE" "$@"
fi
if [[ -n ${FAIL_CONTAINS:-} && "$*" == *"$FAIL_CONTAINS"* ]]; then exit 79; fi
# The fake health probe waits for the background server launch, just as the
# real curl --retry probe waits for the listening server.
if [[ "$name" == curl && "$*" == */api/health ]]; then
  for ((i=0; i<100; i++)); do
    if grep -Fq 'node --import ./tests/assistant-mock.mjs' "$COMMAND_LOG"; then exit 0; fi
    sleep 0.01
  done
  exit 78
fi
"""
        for name in ("node", "npm", "npx", "python", "curl", "docker"):
            exe = self.directory / name
            exe.write_text(stub)
            exe.chmod(0o755)
        self.env = dict(
            os.environ, PATH=str(self.directory) + ":" + os.environ["PATH"],
            REAL_NODE=shutil.which("node"), COMMAND_LOG=str(self.log),
            DATABASE_URL="postgresql://nren:dummy@127.0.0.1:5432/nren_workbook_test",
            SITE_URL="http://127.0.0.1:3000", GITHUB_SHA="a"*40,
            GITHUB_REPOSITORY="test/local", FAIL_CONTAINS="",
        )

    def run_script(self, script, **overrides):
        self.log.write_text("")
        result = subprocess.run(
            ["bash", script], cwd=ROOT, env=dict(self.env, **overrides),
            capture_output=True, text=True, timeout=10,
        )
        return result, self.log.read_text()

    def test_test_pipeline_orders_index_and_mocked_browsers(self):
        result, log = self.run_script("scripts/ci-test.sh")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertLess(log.index("prisma migrate deploy"), log.index("scripts/assistant/index.ts"))
        self.assertLess(log.index("workbook-db.test.ts"), log.index("scripts/assistant/index.ts"))
        self.assertLess(log.index("scripts/assistant/verify-index.ts"), log.index("tests/assistant-db.test.ts"))
        self.assertIn("--test --test-concurrency=1 tests/assistant-db.test.ts tests/assistant-public-db.test.ts tests/assistant-retention.test.ts", log)
        self.assertLess(log.index("npm run build"), log.index("node --import ./tests/assistant-mock.mjs ./node_modules/next/dist/bin/next start"))
        for name in ("http-news-order", "browser-news-order", "browser-assistant", "browser-assistant-v2"):
            self.assertIn(f"node tests/{name}.mjs", log)
            self.assertLess(log.index("tests/assistant-mock.mjs"), log.index(f"node tests/{name}.mjs"))
        self.assertLess(log.index("node tests/browser-assistant.mjs"), log.index("node tests/browser-assistant-v2.mjs"))

    def test_ci_guard_rejects_non_test_database(self):
        result, log = self.run_script("scripts/ci-test.sh", DATABASE_URL="postgresql://nren:dummy@127.0.0.1:5432/nren_readiness")
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("prisma migrate deploy", log)
        self.assertNotIn("npm run lint", log)

    def test_image_smoke_tests_index_twice_before_app_start(self):
        result, log = self.run_script("scripts/ci-images.sh")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(log.count("scripts/assistant/index.ts"), 2)
        self.assertLess(log.index("prisma migrate deploy"), log.index("scripts/assistant/index.ts"))
        self.assertLess(log.rindex("scripts/assistant/index.ts"), log.index("scripts/assistant/verify-index.ts"))
        self.assertLess(log.index("scripts/assistant/verify-index.ts"), log.index("scripts/assistant/maintain.ts"))
        self.assertLess(log.index("scripts/assistant/maintain.ts"), log.index("registry-checker app"))

    def test_image_index_failure_stops_smoke_test(self):
        result, log = self.run_script("scripts/ci-images.sh", FAIL_CONTAINS="scripts/assistant/index.ts")
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("scripts/assistant/maintain.ts", log)
        self.assertNotIn("registry-checker app", log)
