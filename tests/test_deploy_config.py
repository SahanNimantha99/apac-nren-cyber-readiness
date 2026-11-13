import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

class ConfigurationTests(unittest.TestCase):
    def run_config(self, root, fresh=False, domain='readiness.test.org'):
        values=[domain,'admin@test.org','release1']
        if not fresh: values += ['original-session-key-'+'1'*40,'original-encryption-key-'+'2'*40,'original-checker-key-'+'3'*40]
        values += ['smtp.test.org','465','smtp-user','smtp-password','sender@test.org']
        return subprocess.run([sys.executable,str(root/'deploy/configure.py')]+(['--fresh'] if fresh else []),input='\n'.join(values)+'\n',text=True,capture_output=True)
    def test_existing_keys_preserved_and_overwrite_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'deploy').mkdir();shutil.copy('deploy/configure.py',root/'deploy/configure.py')
            result=self.run_config(root);self.assertEqual(result.returncode,0,result.stderr)
            config=root/'.env.production';before=config.read_bytes()
            self.assertIn(b'original-encryption-key-'+b'2'*40,before)
            self.assertIn(b'connection_limit=3',before)
            self.assertEqual(config.stat().st_mode & 0o777,0o600)
            self.assertNotEqual(self.run_config(root,True).returncode,0)
            self.assertEqual(before,config.read_bytes())
    def test_invalid_domain_writes_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'deploy').mkdir();shutil.copy('deploy/configure.py',root/'deploy/configure.py')
            self.assertNotEqual(self.run_config(root,True,'https://bad/path').returncode,0)
            self.assertFalse((root/'.env.production').exists())
if __name__=='__main__':unittest.main()
