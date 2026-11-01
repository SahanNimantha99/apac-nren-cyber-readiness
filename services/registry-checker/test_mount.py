import tempfile,time,re,unittest
from unittest.mock import patch
from werkzeug.test import Client
from werkzeug.middleware.dispatcher import DispatcherMiddleware
from werkzeug.wrappers import Response
import app as web

class MountTests(unittest.TestCase):
 def test_same_site_page_assets_session_job_download(self):
  with tempfile.TemporaryDirectory() as directory:
   app=web.create_app(directory)
   client=Client(DispatcherMiddleware(Response('Not found',404),{'/registry-checker':app}),Response)
   page=client.get('/registry-checker/')
   self.assertEqual(page.status_code,200)
   token=re.search(r'name="csrf-token" content="([^"]+)"',page.text)[1]
   self.assertIn('name="base-path" content="/registry-checker"',page.text)
   self.assertIn('/registry-checker/static/app.js',page.text)
   self.assertIn('Path=/registry-checker',page.headers['Set-Cookie'])
   self.assertEqual(client.get('/registry-checker/static/app.js').status_code,200)
   with patch.object(web.WebClient,'get',side_effect=web.core.Unavailable('Offline test')):
    response=client.post('/registry-checker/api/runs',json={'name':'LEARN','asn':'38229','domain':'learn.ac.lk','country':'LK','aliases':['LEARN CSIRT']},headers={'X-CSRF-Token':token})
    self.assertEqual(response.status_code,202);jid=response.json['id']
    for _ in range(100):
     result=client.get('/registry-checker/api/runs/'+jid).json
     if result['state']=='complete':break
     time.sleep(.01)
    self.assertEqual(result['state'],'complete')
   self.assertEqual(client.get('/registry-checker/api/runs/'+jid+'/download/report').status_code,200)
