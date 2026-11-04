import unittest,tempfile,time,json
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch
import app as web
import registry_checker as core
DATA={'name':'LEARN','asn':'AS38229','domain':'learn.ac.lk','country':'LK','csirt':'LEARN CSIRT','aliases':['Lanka Education and Research Network','LEARN CERT']}
class WebTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.app=web.create_app(self.tmp.name,runner=lambda j:None);self.app.testing=True;self.app.config["SESSION_COOKIE_PATH"]="/";self.c=self.app.test_client();self.c.get('/')
  with self.c.session_transaction() as s:self.token=s['csrf']
 def tearDown(self):self.tmp.cleanup()
 def post(self,path,data):return self.c.post(path,json=data,headers={'X-CSRF-Token':self.token})
 def run_id(self):return self.post('/api/runs',DATA).json['id']
 def test_page(self):self.assertIn(b'Other names used by your organisation',self.c.get('/').data)
 def test_csrf(self):self.assertEqual(self.c.post('/api/runs',json=DATA).status_code,403)
 def test_aliases(self):
  a,_=web.validate(DATA);self.assertEqual(len(a.aliases),2)
  self.assertTrue(core.exact([{'team':'LEARN CERT'}],a,['team']))
 def test_alias_limit(self):
  self.assertEqual(self.post('/api/runs',{**DATA,'aliases':['x']*21}).status_code,400)
 def test_bad_domain(self):self.assertEqual(self.post('/api/runs',{**DATA,'domain':'https://example.org/a'}).status_code,400)
 def test_own_run(self):self.assertEqual(self.c.get('/api/runs/'+self.run_id()).status_code,200)
 def test_session_isolation(self):
  jid=self.run_id();other=self.app.test_client();other.get('/')
  self.assertEqual(other.get('/api/runs/'+jid).status_code,404)
  self.assertEqual(other.get('/api/runs/'+jid+'/download/zip').status_code,404)
 def test_active_limit(self):self.run_id();self.assertEqual(self.post('/api/runs',DATA).status_code,429)
 def test_review_waits(self):self.assertEqual(self.post('/api/runs/'+self.run_id()+'/review/5',{'note':'Checked','listed':'no'}).status_code,409)
 def test_candidates_do_not_confirm_substring(self):
  a,_=web.validate(DATA)
  core.save_candidates(SimpleNamespace(folder=Path(self.tmp.name)),5,[{'team':'LEARN CERT Extended','membership':'Full Member'}],a,['team'])
  v=json.loads((Path(self.tmp.name)/'candidates-5.json').read_text());self.assertEqual(v[0]['match'],'possible');self.assertFalse(core.exact([{'team':'LEARN CERT Extended'}],a,['team']))
 def test_redirect_blocked(self):
  with self.assertRaises(core.Unavailable):web.RestrictedRedirect().redirect_request(None,None,302,'',{},'http://127.0.0.1/secret')
 def test_full_failure_run_and_review(self):
  app=web.create_app(self.tmp.name);app.testing=True;app.config["SESSION_COOKIE_PATH"]="/";c=app.test_client();c.get('/')
  with c.session_transaction() as s:token=s['csrf']
  headers={'X-CSRF-Token':token}
  with patch.object(web.WebClient,'get',side_effect=core.Unavailable('Offline')):
   jid=c.post('/api/runs',json=DATA,headers=headers).json['id']
   for _ in range(100):
    result=c.get('/api/runs/'+jid).json
    if result['state']=='complete':break
    time.sleep(.01)
  self.assertEqual(result['state'],'complete');self.assertEqual(len(result['rows']),8)
  self.assertEqual(c.post('/api/runs/'+jid+'/review/5',json={'note':'<script>bad</script> manually checked','listed':'no'},headers=headers).status_code,200)
  report=c.get('/api/runs/'+jid+'/download/report')
  self.assertEqual(report.status_code,200);self.assertIn(b'&lt;script&gt;',report.data);self.assertNotIn(b'<script>',report.data)
  self.assertEqual(c.get('/api/runs/'+jid+'/download/zip').status_code,200)
if __name__=='__main__':unittest.main()
