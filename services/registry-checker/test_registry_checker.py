import unittest, tempfile, argparse, json
from pathlib import Path
from unittest.mock import patch
import registry_checker as r

class Tests(unittest.TestCase):
 def test_unavailable_never_contradicts(self):
  self.assertEqual(r.compare({}, {'expect':{'signed':True}},True),'Insufficient evidence')
 def test_context(self):self.assertEqual(r.compare({}, {},context=True),'Context only')
 def test_no_claim(self):self.assertEqual(r.compare({'signed':True},{}),'No survey answer')
 def test_matches(self):self.assertEqual(r.compare({'signed':True},{'expect':{'signed':True}}),'Confirms')
 def test_mismatch(self):self.assertEqual(r.compare({'listed':True},{'expect':{'listed':False}}),'Contradicts')
 def test_partial(self):self.assertEqual(r.compare({'signed':True,'secure':False},{'expect':{'signed':True,'secure':True}}),'Partially confirms')
 def test_missing_expected_field(self):self.assertEqual(r.compare({'signed':True},{'expect':{'secure':True}}),'Insufficient evidence')
 def test_name_ambiguity(self):
  a=argparse.Namespace(name='LEARN',csirt='LEARN CSIRT')
  self.assertEqual(r.exact([{'name':'LEARNER'},{'name':'learn'}],a,['name']),[{'name':'learn'}])
 def test_csv_injection(self):self.assertEqual(r.safe_csv('=1+1'),"'=1+1")
 def test_flatten(self):self.assertEqual(r.flatten([[{'entityid':'x'}]]),[{'entityid':'x'}])
 def test_network_failure_still_outputs_eight_rows(self):
  with tempfile.TemporaryDirectory() as d,patch.object(r.Client,'get',side_effect=r.Unavailable('offline')):
   r.main(['--name','Example','--asn','123','--domain','example.org','--country','LK','--out',d,'--non-interactive'])
   rows=json.loads(next(Path(d).rglob('results.json')).read_text())
   self.assertEqual(len(rows),8)
   self.assertTrue(all(x['verdict']=='Insufficient evidence' for x in rows if x['check']!=4))
 def test_rpki_partial(self):
  self.assertEqual(r.compare({'all_valid':False,'some_valid':True},{'expect':{'all_valid':True}}),'Partially confirms')
 def test_apnic_weighted_counts(self):
  class C:
   def get(self,url):return '<a href="https://stats.labs.apnic.net/cgi-bin/json-table.pl?x=LK">JSON</a>'
   def json(self,url):return {'data':[{'cc':'LK','date':str(r.TODAY-r.dt.timedelta(days=i)), '1_day':{'seen':100 if i else 1000,'validating':10 if i else 500,'partial_validating':0}} for i in range(7)]}
  result,_,_,missing=r.apnic(C(),argparse.Namespace(country='LK'),4)
  self.assertIn('35.00%',result);self.assertFalse(missing)
 def test_apnic_missing_day(self):
  class C:
   def get(self,url):return '<a href="https://stats.labs.apnic.net/cgi-bin/json-table.pl?x=LK">JSON</a>'
   def json(self,url):return {'data':[{'cc':'LK','date':str(r.TODAY),'1_day':{'seen':100,'validating':10,'partial_validating':0}}]}
  with self.assertRaises(r.Unavailable):r.apnic(C(),argparse.Namespace(country='LK'),4)
 def test_dns_stale(self):
  class C:
   def get(self,url):
    if url.endswith('.js'):return 'var node_info = '+json.dumps({'DNSKEY-1|example.org|x':[{'status':'SECURE'}],'DS-1|example.org|x':[{'status':'SECURE'}]})+';'
    return '<abbr class="timeago" title="2000-01-01T00:00:00+00:00"></abbr> $.ajax("/d/example.org/x/dnssec/auth_graph.js"'
  _,facts,_,missing=r.dns(C(),argparse.Namespace(domain='example.org'))
  self.assertTrue(facts['secure']);self.assertTrue(missing)
 def test_first_pagination(self):
  class C:
   def json(self,url):
    return {'status':'OK','total':2,'data':[{'team':'LEARN CSIRT'}] if 'offset=1' in url else [{'team':'Another'}]}
  _,facts,_,missing=r.first(C(),argparse.Namespace(country='LK',name='LEARN',csirt='LEARN CSIRT'))
  self.assertTrue(facts['listed']);self.assertFalse(missing)
 def test_edugain_substring_not_exact(self):
  class C:
   def json(self,url):return [[{'entityid':'https://example.org/idp-extra'}]]
  _,facts,_,missing=r.edugain(C(),argparse.Namespace(idp='https://example.org/idp'))
  self.assertEqual(facts,{});self.assertTrue(missing)
 def test_bad_asn(self):
  with self.assertRaises(SystemExit):r.main(['--name','X','--asn','0','--domain','example.org','--country','LK'])
if __name__=='__main__':unittest.main()
