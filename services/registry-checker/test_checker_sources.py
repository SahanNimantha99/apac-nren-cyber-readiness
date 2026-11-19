"""Offline regression tests; no external network or private survey required."""
import copy, json, tempfile, unittest
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch
import registry_checker as r
import app as web

A=SimpleNamespace(asn='AS38229',domain='example.org',name='Example',csirt='Example CERT',aliases=[],country='LK',idp='https://example.org/idp',federation='')

def he(total=2, valid=1, invalid=0):
    counts={'all':(total,valid,invalid),'v4':(1,1,0),'v6':(1,0,0)}
    summary='AS38229 '+''.join(f'{label} ({family}): {value}<br/>' for family,values in counts.items() for label,value in zip(('Prefixes Originated','RPKI Originated Valid','RPKI Originated Invalid'),values))
    return summary+"<table id='table_prefixes4'><tr><td><img alt='ROA Signed and Valid'>192.0.2.0/24</td></tr></table><table id='table_prefixes6'><tr><td>2001:db8::/32</td></tr></table>"

class DNSClient:
    def __init__(self,signed=True,linked=True,ad=True,servfail=False,hostname=False):
        self.signed=signed;self.linked=linked;self.ad=ad;self.servfail=servfail;self.hostname=hostname;self.urls=[]
    def json(self,url):
        self.urls.append(url);q=parse_qs(urlparse(url).query);kind=q['type'][0];name=q['name'][0];cd=q['cd'][0]=='true'
        types={'SOA':6,'DNSKEY':48,'DS':43}
        d={'Status':0,'TC':False,'CD':cd,'AD':self.ad,'Question':[{'name':name+'.','type':types[kind]}]}
        def record(t,data=''):return {'name':'example.org.','type':t,'data':data}
        if kind=='SOA':
            if self.servfail and not cd:d['Status']=2
            else:d['Authority' if name.startswith('www.') else 'Answer']=[record(6)]
        elif kind=='DNSKEY':
            d['Answer' if self.signed else 'Authority']=[record(48),record(46,'dnskey 13 rest')] if self.signed else [record(6)]
        elif kind=='DS':d['Answer' if self.linked else 'Authority']=[record(43)] if self.linked else [record(6)]
        return d

class Sources(unittest.TestCase):
    def rpki(self,text):
        with tempfile.TemporaryDirectory() as d:
            c=SimpleNamespace(folder=Path(d),get=lambda url:text)
            out=r.rpki(c,A)
            self.assertEqual(len(json.loads((Path(d)/'prefix-results.json').read_text())),2)
            return out
    def test_he_totals_and_no_roa(self):
        result,facts,date,missing=self.rpki(he())
        self.assertIn('2 originated',result);self.assertIn('1 no ROA',result)
        self.assertFalse(facts['all_valid']);self.assertEqual(date,'');self.assertFalse(missing)
    def test_he_no_silent_ripe_fallback(self):
        with self.assertRaises(r.Unavailable):self.rpki('<html>Forbidden</html>')
    def test_he_inconsistent_summary(self):
        with self.assertRaises(r.Unavailable):self.rpki(he(total=3))
    def test_he_inconsistent_rows(self):
        with self.assertRaises(r.Unavailable):self.rpki(he().replace('ROA Signed and Valid','ROA Signed and Invalid'))
    def test_he_missing_table(self):
        with self.assertRaises(r.Unavailable):self.rpki(he().replace('table_prefixes6','changed'))
    def test_he_wrong_asn(self):
        with self.assertRaises(r.Unavailable):self.rpki(he().replace('AS38229','AS63961'))
    def test_he_zero_ipv6_can_omit_table(self):
        text=he().replace('Prefixes Originated (all): 2','Prefixes Originated (all): 1').replace('Prefixes Originated (v6): 1','Prefixes Originated (v6): 0')
        text=text[:text.index("<table id='table_prefixes6'")]
        with tempfile.TemporaryDirectory() as d:
            result,facts,_,missing=r.rpki(SimpleNamespace(folder=Path(d),get=lambda url:text),A)
        self.assertTrue(facts['all_valid']);self.assertFalse(missing)
    def test_apnic_invalid_percentage(self):
        c=SimpleNamespace(get=lambda url:'<a href="https://stats.labs.apnic.net/cgi-bin/rpki-json-table.pl?x=LK38229">JSON</a>',json=lambda url:{'data':[{'cc':'LK','as':'AS38229','date':str(r.TODAY),'7':{'seen':1,'filtered':1,'filter_rate':120}}]})
        with self.assertRaises(r.Unavailable):r.apnic(c,A,2)
    def test_apnic_future_requires_review(self):
        c=SimpleNamespace(get=lambda url:'<a href="https://stats.labs.apnic.net/cgi-bin/rpki-json-table.pl?x=LK38229">JSON</a>',json=lambda url:{'data':[{'cc':'LK','as':'AS38229','date':str(r.TODAY+r.dt.timedelta(days=1)),'7':{'seen':1,'filtered':1,'filter_rate':50}}]})
        self.assertTrue(r.apnic(c,A,2)[3])
    def test_dns_secure(self):
        result,facts,_,missing=r.dns(DNSClient(),A)
        self.assertEqual(facts,{'signed':True,'linked':True,'secure':True});self.assertFalse(missing)
        self.assertIn('signatures 1',result)
    def test_dns_unsigned(self):
        _,facts,_,missing=r.dns(DNSClient(False,False,False),A)
        self.assertEqual(facts,{'signed':False,'linked':False,'secure':False});self.assertFalse(missing)
    def test_dns_signed_without_ds(self):
        result,facts,_,missing=r.dns(DNSClient(True,False,False),A)
        self.assertIn('signed, no parent DS',result);self.assertTrue(facts['signed']);self.assertFalse(facts['secure']);self.assertFalse(missing)
    def test_dns_bogus_not_unsigned(self):
        result,facts,_,missing=r.dns(DNSClient(True,True,False,True),A)
        self.assertIn('SERVFAIL',result);self.assertTrue(facts['signed']);self.assertFalse(facts['secure']);self.assertFalse(missing)
    def test_dns_host_discovers_zone(self):
        result,facts,_,missing=r.dns(DNSClient(),SimpleNamespace(domain='www.example.org'))
        self.assertIn('zone example.org',result);self.assertTrue(facts['secure']);self.assertFalse(missing)
    def test_dns_fallback(self):
        c=DNSClient();original=c.json
        def lookup(url):
            if 'dns.google' in url:raise r.Unavailable('offline')
            return original(url)
        c.json=lookup
        result,facts,_,_=r.dns(c,A);self.assertIn('cloudflare-dns.com',result);self.assertTrue(facts['secure'])
    def test_dns_both_offline(self):
        with self.assertRaises(r.Unavailable):r.dns(SimpleNamespace(json=lambda url: (_ for _ in ()).throw(r.Unavailable('offline'))),A)
    def test_dns_wrong_question(self):
        with self.assertRaises(r.Unavailable):r.dns(SimpleNamespace(json=lambda url:{'Status':0,'Question':[]}),A)
    def test_dns_empty_response_not_unsigned(self):
        c=DNSClient(False,False,False);orig=c.json
        def lookup(url):
            d=orig(url)
            if 'type=DNSKEY' in url:d.pop('Authority',None)
            return d
        c.json=lookup
        with self.assertRaises(r.Unavailable):r.dns(c,A)
    def test_dns_nxdomain(self):
        c=DNSClient();orig=c.json
        def lookup(url):d=orig(url);d['Status']=3;return d
        c.json=lookup
        with self.assertRaises(r.Unavailable):r.dns(c,A)
    def test_dns_truncated(self):
        c=DNSClient();orig=c.json
        def lookup(url):d=orig(url);d['TC']=True;return d
        c.json=lookup
        with self.assertRaises(r.Unavailable):r.dns(c,A)
    def test_apcert_exact(self):
        c=SimpleNamespace(get=lambda url:'<table><tr><th>Team</th><th>Official Team Name</th><th>Economy</th></tr><tr><td>Example CERT</td><td>Example team</td><td>Sri Lanka</td></tr></table>')
        _,facts,_,missing=r.apcert(c,A);self.assertEqual(facts,{'listed':True});self.assertFalse(missing)
    def test_apcert_national_not_nren(self):
        c=SimpleNamespace(get=lambda url:'<table><tr><th>Team</th><th>Official Team Name</th><th>Economy</th></tr><tr><td>National CERT</td><td>National Team</td><td>Sri Lanka</td></tr></table>')
        _,facts,_,missing=r.apcert(c,A);self.assertEqual(facts,{});self.assertTrue(missing)
    def test_apcert_changed_layout(self):
        with self.assertRaises(r.Unavailable):r.apcert(SimpleNamespace(get=lambda url:'unavailable'),A)
    def test_edugain_unknown_not_negative(self):
        c=SimpleNamespace(json=lambda url:[[{'entityid':A.idp,'eccs_status':None,'sirtfi_status':None}]])
        result,facts,_,_=r.edugain(c,A)
        self.assertEqual(facts,{'idp_listed':True});self.assertIn('unknown',result)
    def test_edugain_known_status(self):
        c=SimpleNamespace(json=lambda url:[[{'entityid':A.idp,'eccs_status':'3','sirtfi_status':'0'}]])
        _,facts,_,_=r.edugain(c,A);self.assertFalse(facts['sirtfi']);self.assertFalse(facts['eccs_pass'])
    def test_ti_exact_and_status(self):
        c=SimpleNamespace(json=lambda url:[{'official_name':'Example CERT','country':{'code':'LK'},'classification':{'name':'Accredited'}}])
        _,facts,_,missing=r.ti(c,A);self.assertEqual(facts,{'status':'Accredited'});self.assertFalse(missing)
    def test_new_sources_allowed_in_web(self):
        self.assertTrue({'dns.google','cloudflare-dns.com','bgp.he.net','www.apcert.org'}<=web.ALLOWED)
    def test_unapproved_source_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(r.Unavailable):r.Client(Path(d)).get('https://127.0.0.1/test')
    def test_http_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(r.Unavailable):r.Client(Path(d)).get('http://bgp.he.net/AS38229')

if __name__=='__main__':unittest.main()
