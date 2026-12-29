"""Run the actual release/backup scripts with deterministic Docker, restic and HTTPS boundaries."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
REVISION = "a" * 40
DOCKER = """#!/usr/bin/env python3
import json, os, shutil, sys
from pathlib import Path
args=sys.argv[1:]
command=" ".join(args)
with open("commands", "a") as f: print(command, file=f)
if args[0]=="create": print("candidate")
elif args[:2]==["image","inspect"]: print("a"*40)
elif args[0]=="cp": shutil.copy(Path(os.environ["SOURCE"]) / args[1].split(":/app/",1)[1],args[2])
elif "--format json" in command:
    volume="wrong" if os.environ.get("FAIL")=="storage" and "/candidate/" in command else "nren_pgdata"
    print(json.dumps({"name":"nren","services":{},"volumes":{"pgdata":{"name":volume}}}))
elif "ps --status running -q db" in command: print("running-db")
elif "ps --services --status running" in command: print("app","registry-checker","caddy",sep="\\n")
elif "information_schema" in command: print(5)
elif "printenv DOMAIN" in command: print("example.invalid")
elif "prisma migrate deploy" in command and os.environ.get("FAIL")=="migrate": sys.exit(1)
elif "scripts/assistant/index.ts" in command and os.environ.get("FAIL")=="index": sys.exit(1)
"""
class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        shutil.copytree(ROOT / "deploy", self.root / "deploy")
        for file in ("docker-compose.prod.yml", "Caddyfile"):
            shutil.copy(ROOT / file, self.root / file)
        self.envfile = self.root / ".env.production"
        self.original = b"APP_IMAGE=old-app\nOPS_IMAGE=old-ops\nCHECKER_IMAGE=old-checker\nSESSION_SECRET='space $ # value'\n"
        self.envfile.write_bytes(self.original)
        (self.root / ".backup.env").write_text("RESTIC_REPOSITORY=s3:test\nRESTIC_PASSWORD=test\n")
        binaries = self.root / "bin"
        binaries.mkdir()
        scripts = {
            "docker": DOCKER,
            "curl": '#!/bin/sh\n[ "$FAIL" != health ] || exit 1\necho \'class="nren-header" id="assessment"\'',
            "restic": '#!/bin/sh\necho "restic $1" >> commands\n[ "$1" != check ] || [ "$FAIL" != backup ]',
        }
        for name, body in scripts.items():
            path = binaries / name
            path.write_text(body)
            path.chmod(0o755)
        self.environment = dict(os.environ, PATH=str(binaries) + ":" + os.environ["PATH"], SOURCE=str(ROOT))

    def run_release(self, failure=""):
        result = subprocess.run(["bash","deploy/deploy.sh","--release",REVISION,
                                 *["sha256:" + x * 64 for x in "abc"]],
                                cwd=self.root, env=dict(self.environment,FAIL=failure), capture_output=True,text=True)
        return result, (self.root / "commands").read_text()

    def test_success(self):
        result, log = self.run_release()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertLess(log.index("restic check"), log.index("prisma migrate deploy"))
        self.assertLess(log.index("prisma migrate deploy"), log.index("scripts/assistant/index.ts"))
        self.assertLess(log.index("scripts/assistant/index.ts"), log.index("--force-recreate"))
        self.assertEqual((self.root/".deployed-revision").read_text().strip(),REVISION)
        self.assertEqual(next(self.root.glob(".releases/*/previous/.env.production")).read_bytes(),self.original)
        self.assertIn(b"SESSION_SECRET='space $ # value'",self.envfile.read_bytes())
        self.assertEqual(self.envfile.stat().st_mode & 0o777,0o600)

    def test_backup_failure_leaves_existing_release(self):
        result, log = self.run_release("backup")
        self.assertNotEqual(result.returncode,0)
        self.assertNotIn("prisma migrate deploy",log)
        self.assertIn("start app",log)
        self.assertEqual(self.envfile.read_bytes(),self.original)

    def test_storage_change_aborts_before_downtime(self):
        result, log = self.run_release("storage")
        self.assertNotEqual(result.returncode,0)
        self.assertNotIn("stop app",log)
        self.assertEqual(self.envfile.read_bytes(),self.original)

    def test_failed_migration_blocks_next_deployment(self):
        result, log = self.run_release("migrate")
        self.assertNotEqual(result.returncode,0)
        self.assertNotIn("--force-recreate",log)
        self.assertTrue((self.root/".deploy-review-required").exists())
        self.assertNotEqual(self.run_release()[0].returncode,0)

    def test_failed_indexing_requires_review_and_blocks_startup(self):
        result, log = self.run_release("index")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("prisma migrate deploy", log)
        self.assertIn("scripts/assistant/index.ts", log)
        self.assertNotIn("--force-recreate", log)
        self.assertFalse((self.root/".deployed-revision").exists())
        self.assertTrue((self.root/".deploy-review-required").exists())
        self.assertNotEqual(self.run_release()[0].returncode, 0)

    def test_unhealthy_release_is_not_marked_live(self):
        result, log = self.run_release("health")
        self.assertNotEqual(result.returncode,0)
        self.assertIn("--force-recreate",log)
        self.assertFalse((self.root/".deployed-revision").exists())
        self.assertTrue((self.root/".deploy-review-required").exists())
