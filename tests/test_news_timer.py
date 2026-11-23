import subprocess
import tempfile
import unittest
from pathlib import Path


class NewsTimerTests(unittest.TestCase):
    def test_render_without_host_installation(self):
        for script in ("deploy/install-news-timer.sh", "deploy/run-news-collector.sh"):
            subprocess.run(["bash", "-n", script], check=True)
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(["bash", "deploy/install-news-timer.sh", "--render", tmp], check=True)
            timer = (Path(tmp) / "nren-news.timer").read_text()
            self.assertIn("Persistent=true", timer)
            self.assertIn("OnCalendar=*-*-* *:0/5:00", timer)
            service = (Path(tmp) / "nren-news.service").read_text()
            self.assertIn("Type=oneshot", service)
            self.assertIn("ExecStart=/usr/local/sbin/nren-news-pickup", service)

    def test_deployment_review_defers_before_docker(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name in (".env.production", "docker-compose.prod.yml", ".deploy-review-required"):
                (Path(tmp) / name).touch()
            result = subprocess.run(["bash", str(Path("deploy/run-news-collector.sh").resolve())],
                                    cwd=tmp, capture_output=True, text=True, check=True)
            self.assertIn("pickup deferred", result.stdout)
