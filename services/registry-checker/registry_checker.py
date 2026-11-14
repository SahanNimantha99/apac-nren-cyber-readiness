#!/usr/bin/env python3
"""Passive NREN registry checker. Python 3.10+, standard library only."""
import argparse, csv, datetime as dt, html, json, re, sys, time
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlparse
from urllib.request import Request, urlopen

VERSION = '1.0.0'
TODAY = dt.datetime.now(dt.timezone.utc).date()
PAGES = {1:'https://bgp.he.net/',2:'https://stats.labs.apnic.net/rpki/',3:'https://dnsviz.net/',4:'https://stats.labs.apnic.net/dnssec/',5:'https://www.first.org/members/teams/',6:'https://www.apcert.org/about/structure/members.html',7:'https://www.trusted-introducer.org/trusted-introducer/directory/',8:'https://technical.edugain.org/entities'}
NAMES = ['RPKI coverage','ROV measurement','Domain DNSSEC','Country DNSSEC context','FIRST membership','APCERT membership','Trusted Introducer','eduGAIN federation and IdP']
class Unavailable(Exception): pass

class Client:
    def __init__(self, folder, timeout=25):
        self.folder=folder; self.timeout=timeout; self.evidence=[]
    def get(self,url):
        # All URLs originate from fixed public sources, never an NREN system.
        if urlparse(url).hostname not in {'stat.ripe.net','stats.labs.apnic.net','dnsviz.net','api.first.org','www.trusted-introducer.org','technical.edugain.org'}:
            raise Unavailable('Unapproved source host')
        req=Request(url,headers={'User-Agent':'NREN-Registry-Checker/'+VERSION})
        for attempt in range(2):
            try:
                with (self.opener.open(req,timeout=self.timeout) if hasattr(self,'opener') else urlopen(req,timeout=self.timeout)) as r:
                    b=r.read(30_000_001)
                if len(b)>30_000_000: raise Unavailable('Source exceeds 30 MB limit')
                name=f'evidence-{len(self.evidence)+1:03}.txt'
                (self.folder/name).write_bytes(b)
                self.evidence.append({'url':url,'file':name,'retrieved_utc':dt.datetime.now(dt.timezone.utc).isoformat()})
                return b.decode('utf-8-sig')
            except (OSError,ValueError) as e:
                if attempt: raise Unavailable(f'Lookup failed: {type(e).__name__}: {e}') from e
                time.sleep(0.4)
    def json(self,url):
        try:return json.loads(self.get(url))
        except ValueError as e:raise Unavailable('Source did not return valid JSON') from e

def api(c,endpoint,**params):
    d=c.json('https://stat.ripe.net/data/'+endpoint+'/data.json?'+urlencode(params))
    if d.get('status')!='ok':raise Unavailable('RIPE API did not report success')
    return d['data']

def rpki(c,a):
    # One observation instant avoids counting withdrawn routes from a two-week window.
    now=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S')
    d=api(c,'announced-prefixes',resource=a.asn,starttime=now,endtime=now,min_peers_seeing=1)
    prefixes=sorted({p['prefix'] for p in d['prefixes']})
    if not prefixes:raise Unavailable('No announced prefixes in RIPE RIS observation')
    counts={'valid':0,'invalid':0,'not_found':0,'unavailable':0}; details=[]
    for p in prefixes:
        try:
            status=api(c,'rpki-validation',resource=a.asn[2:],prefix=p)['status']
            kind={'valid':'valid','invalid_asn':'invalid','invalid_length':'invalid','unknown':'not_found'}.get(status,'unavailable')
        except Unavailable:status='lookup_error';kind='unavailable'
        counts[kind]+=1;details.append({'prefix':p,'status':status})
    (c.folder/'prefix-results.json').write_text(json.dumps(details,indent=2))
    facts={'all_valid':counts['valid']==len(prefixes),'any_invalid':counts['invalid']>0,'some_valid':counts['valid']>0}
    if counts['unavailable']:facts={}
    return f"{len(prefixes)} observed prefixes; {counts['valid']} valid, {counts['invalid']} invalid, {counts['not_found']} no ROA, {counts['unavailable']} unavailable. RIS visibility may differ from HE.",facts,str(d.get('query_endtime','')),bool(counts['unavailable'])

def apnic(c,a,kind):
    page=f'https://stats.labs.apnic.net/{"rpki/"+a.asn if kind==2 else "dnssec/"+a.country}'
    text=c.get(page)
    links=re.findall(r'href=[\"\']([^\"\']+)[\"\']',text)
    links=[html.unescape(x) for x in links if 'json-table.pl?' in x]
    if not links:raise Unavailable('APNIC export link not found; source layout may have changed')
    data=c.json(urljoin(page,links[0]))['data']
    rows=[r for r in data if r.get('cc')==a.country and (kind==4 or r.get('as')==a.asn)]
    if not rows:raise Unavailable('No measurements for requested identifier')
    r=max(rows,key=lambda r:r['date']); date=dt.date.fromisoformat(r['date'])
    stale=(dt.datetime.now(dt.timezone.utc).date()-date).days>14
    if kind==2:
        v=r['7']; pct=float(v['filter_rate'])
        if v['seen']+v['filtered']<=0:raise Unavailable('No ROV samples')
        return f"APNIC I-ROV filtering {pct:.2f}% (7-day window). Measurement signal; does not prove local router policy.",{'filtering_percent':pct},r['date'],stale
    # Derive seven-day rate from daily COUNTS, not an average of percentages.
    wanted={date-dt.timedelta(days=i) for i in range(7)}
    selected={dt.date.fromisoformat(x['date']):x['1_day'] for x in rows if dt.date.fromisoformat(x['date']) in wanted}
    if set(selected)!=wanted:raise Unavailable('Incomplete seven-day country data')
    seen=sum(v['seen'] for v in selected.values())
    if seen<=0:raise Unavailable('No country samples')
    validating=100*sum(v['validating'] for v in selected.values())/seen
    mixed=100*sum(v['partial_validating'] for v in selected.values())/seen
    return f"Validating {validating:.2f}%; mixed {mixed:.2f}%; combined {validating+mixed:.2f}% (7-day counts, {seen} samples). Country context only.",{},r['date'],stale

def dns(c,a):
    page=f'https://dnsviz.net/d/{a.domain}/dnssec/'
    t=c.get(page)
    date=re.search(r'class="timeago" title="([^"]+)"',t)
    graph=re.search(r'\$\.ajax\("([^"]+/auth_graph\.js)"',t)
    if not date or not graph:raise Unavailable('No stored DNSViz analysis or source layout changed')
    stamp=dt.datetime.fromisoformat(date[1]); age=(dt.datetime.now(dt.timezone.utc)-stamp).days
    g=c.get(urljoin(page,graph[1])); m=re.search(r'var node_info\s*=\s*',g)
    if not m:raise Unavailable('DNSViz graph data missing')
    nodes,_=json.JSONDecoder().raw_decode(g[m.end():]) # Never execute downloaded JavaScript.
    keys=[v for k,vs in nodes.items() if k.startswith('DNSKEY-') and '|'+a.domain+'|' in k for v in vs]
    ds=[v for k,vs in nodes.items() if k.startswith('DS-') and '|'+a.domain+'|' in k for v in vs]
    secure_keys=any(v.get('status')=='SECURE' for v in keys)
    secure_ds=any(v.get('status')=='SECURE' for v in ds)
    facts={'signed':bool(keys),'linked':bool(ds),'secure':secure_keys and secure_ds}
    # Absence of graph nodes alone is not proof of an unsigned domain.
    if not keys: facts={}
    return f"Stored DNSViz analysis: DNSKEY {'present' if keys else 'not identified'}; DS {'present' if ds else 'not identified'}; secure key and DS {'yes' if secure_keys and secure_ds else 'not established'}. Age {age} days. No new DNSViz test triggered.",facts,stamp.isoformat(),age>7 or not keys

def exact(records,a,fields):
    names={x.casefold().strip() for x in (a.name,a.csirt,*getattr(a,'aliases',[])) if x}
    return [r for r in records if any(str(r.get(f,'')).casefold().strip() in names for f in fields)]

def save_candidates(c,number,records,a,fields):
    if not hasattr(c,'folder'):return
    names=[x.casefold().strip() for x in (a.name,a.csirt,*getattr(a,'aliases',[])) if x.strip()]
    candidates=[]
    for record in records:
        matched=[alias for alias in names if any(alias in str(record.get(f,'')).casefold() for f in fields)]
        if matched:
            candidates.append({'name':record.get(fields[0],''),'other_names':[record.get(f,'') for f in fields[1:]],'matched_aliases':matched,'status':record.get('membership') if number==5 else record.get('classification',{}).get('name'),'match':'exact' if exact([record],a,fields) else 'possible'})
    (c.folder/('candidates-'+str(number)+'.json')).write_text(json.dumps(candidates,indent=2),encoding='utf-8')

def first(c,a):
    rows=[];offset=0
    while True:
        d=c.json('https://api.first.org/data/v1/teams?'+urlencode({'country':a.country,'limit':100,'offset':offset}))
        if d.get('status')!='OK':raise Unavailable('FIRST API error')
        batch=d['data']; rows+=batch;offset+=len(batch)
        if offset>=d['total']:break
        if not batch or offset>10000:raise Unavailable('FIRST pagination incomplete')
    found=exact(rows,a,['team','team-full','host'])
    save_candidates(c,5,rows,a,['team','team-full','host'])
    if len(found)!=1:return 'No unique exact name match. Check aliases and country directory manually.',{},'',True
    r=found[0];return f"Exact record: {r['team']}; {r.get('membership','membership not supplied')}.",{'listed':True},'',False

def ti(c,a):
    rows=c.json('https://www.trusted-introducer.org/trusted-introducer/directory/downloads/json/teams/')
    rows=[r for r in rows if r.get('country',{}).get('code')==a.country]
    found=exact(rows,a,['official_name','short_name','host_organisation'])
    save_candidates(c,7,rows,a,['official_name','short_name','host_organisation'])
    if len(found)!=1:return 'No unique exact name match. Check aliases in the directory manually.',{},'',True
    r=found[0];status=r['classification']['name']
    return f"{r['official_name']}: {status}.",{'status':status},'',False

def flatten(value):
    if isinstance(value,list):return [r for v in value for r in flatten(v)]
    return [value] if isinstance(value,dict) and 'entityid' in value else []

def edugain(c,a):
    if not a.idp:raise Unavailable('IdP entity ID not supplied')
    base='https://technical.edugain.org/api.php?'
    rows=flatten(c.json(base+urlencode({'action':'list_entities','format':'json','type':'idp','search_type':'entityid','e_id':a.idp})))
    found=[r for r in rows if r.get('entityid')==a.idp]
    if len(found)!=1:return 'No unique exact IdP entity match. Review federation and IdP pages.',{},'',True
    r=found[0];facts={'idp_listed':True,'sirtfi':str(r.get('sirtfi_status'))=='1','eccs_pass':str(r.get('eccs_status'))=='1'}
    return f"IdP listed under {r.get('code')}; Sirtfi {'asserted' if facts['sirtfi'] else 'not asserted'}; ECCS status {r.get('eccs_status','unknown')} (1=OK, 2=warning, 3=error). Federation input: {a.federation or 'unspecified'}. R&S and federation membership require review.",facts,'',False

def compare(facts,claim,unavailable=False,context=False):
    if context:return 'Context only'
    if unavailable:return 'Insufficient evidence'
    if not claim:return 'No survey answer'
    expect=claim.get('expect',{})
    if not expect or any(k not in facts for k in expect):return 'Insufficient evidence'
    if expect=={'all_valid': True} and not facts['all_valid'] and facts.get('some_valid'):
        return 'Partially confirms'
    matches=[facts[k]==v for k,v in expect.items()]
    return 'Confirms' if all(matches) else 'Partially confirms' if any(matches) else 'Contradicts'

def safe_csv(s):
    s=str(s)
    return "'"+s if s.lstrip().startswith(('=','+','-','@')) else s

def short_result(value):
    return value[:330]+('... See CSV.' if len(value)>330 else '')

def report(folder,a,rows):
    fields=['check','name','result','verdict','measurement_date','checked_utc','source','method','survey_year','survey_source','survey_status','survey_answer']
    with (folder/'results.csv').open('w',newline='',encoding='utf-8-sig') as f:
        w=csv.DictWriter(f,fieldnames=fields);w.writeheader()
        for r in rows:w.writerow({k:safe_csv(r.get(k,'')) for k in fields})
    (folder/'results.json').write_text(json.dumps(rows,indent=2),encoding='utf-8')
    esc=html.escape
    year = next((r.get('survey_year') for r in rows if r.get('survey_year')), None)
    source = next((r.get('survey_source') for r in rows if r.get('survey_year')), '')
    comparison_source = f'Survey comparison: {year} (latest available {source}).' if year else 'No eligible survey comparison in this run.'
    cards=''.join(f'<tr><td>{r["check"]}. {esc(r["name"])}</td><td>{esc(short_result(r["result"]))}</td><td>{esc(r["verdict"])}</td></tr>' for r in rows)
    body=f'''<!doctype html><meta charset="utf-8"><title>NREN registry report</title><style>
@page {{size:A4; margin:12mm}} body{{font:10pt Calibri,Arial,sans-serif;color:#22453B;max-width:185mm;margin:20px auto}} h1{{background:#3A6B5C;color:white;padding:16px;font-size:20pt}}table{{border-collapse:collapse;width:100%;font-size:9pt}}td,th{{padding:8px;border:1px solid #B7CDBE;vertical-align:top}}th{{background:#E3ECE6;text-align:left}}tr{{break-inside:avoid}}td:first-child{{width:23%}}td:last-child{{width:19%}}footer{{font-size:8pt;margin-top:12px}}@media print{{body{{margin:0}}}}</style>
<h1>NREN Registry Checker</h1><p>{esc(a.name[:80])} | {esc(a.asn)} | {esc(a.domain[:80])} | {dt.datetime.now(dt.timezone.utc).date()} UTC | {VERSION}</p>
<p>{esc(comparison_source)} Live checks use current public records.</p>
<p>Public-record self-assessment. Unavailable or old evidence does not mean a security control is absent.</p>
<table><tr><th>Check</th><th>Finding</th><th>Survey comparison</th></tr>{cards}</table>
<footer>Sources: RIPE RIS/RPKI, APNIC Labs (re-use with attribution), DNSViz, FIRST, APCERT, Trusted Introducer and eduGAIN. Measurement dates, source links and evidence are in the accompanying CSV/JSON. Membership names require identity review. No official benchmark score is assigned.</footer>'''
    (folder/'report.html').write_text(body,encoding='utf-8')

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    for key in ['name','asn','domain','country']:p.add_argument('--'+key,required=True)
    for key in ['csirt','federation','idp']:p.add_argument('--'+key,default='')
    p.add_argument('--alias',dest='aliases',action='append',default=[],help='Additional directory name; repeat for multiple aliases')
    p.add_argument('--claims',type=Path);p.add_argument('--out',type=Path,default=Path('registry-results'))
    p.add_argument('--non-interactive',action='store_true');p.add_argument('--timeout',type=int,default=25)
    a=p.parse_args(argv);a.asn=a.asn.upper().removeprefix('AS');a.country=a.country.upper();a.domain=a.domain.lower().rstrip('.')
    if not a.asn.isdigit() or not 1<=int(a.asn)<=4294967295:p.error('ASN must be a number such as AS38229')
    a.asn='AS'+str(int(a.asn))
    if not re.fullmatch('[A-Z]{2}',a.country):p.error('Use a two-letter country code such as LK')
    if not re.fullmatch(r'(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}',a.domain):p.error('Supply the main domain, without https:// or a path')
    if not 1<=a.timeout<=120:p.error('Timeout must be 1 to 120 seconds')
    claims={}
    if a.claims:
        try:
            claims=json.loads(a.claims.read_text(encoding='utf-8'))
            if not isinstance(claims,dict) or any(not isinstance(v,dict) or not isinstance(v.get('expect',{}),dict) or not isinstance(v.get('answer',''),str) for v in claims.values()):raise ValueError('Expected claim objects containing answer text and expect objects')
        except (OSError,ValueError) as e:p.error('Invalid claims file: '+str(e))
    folder=a.out/dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ');folder.mkdir(parents=True)
    c=Client(folder,a.timeout);rows=[]
    functions={1:rpki,2:lambda c,a:apnic(c,a,2),3:dns,4:lambda c,a:apnic(c,a,4),5:first,7:ti,8:edugain}
    for n,name in enumerate(NAMES,1):
        print(f'{n}/8 {name} ...',flush=True);start=len(c.evidence)
        try:
            if n==6:result,facts,date,missing=('Search the NREN and CSIRT names; record own membership separately from national CERT membership.',{},'',True)
            else:result,facts,date,missing=functions[n](c,a)
        except (Unavailable,KeyError,TypeError,ValueError) as e:result,facts,date,missing=(str(e),{},'',True)
        method='automatic' if n!=6 else 'manual';claim=claims.get(str(n),{})
        if n>=5 and (missing or n==8) and not a.non_interactive:
            print(result+'\nReview: '+PAGES[n])
            if n==8:print('Federation page: https://technical.edugain.org/status\nRecord R&S, federation status and ECCS details; no active tests.')
            try:note=input('Enter reviewed finding (Enter to leave unresolved): ').strip()
            except EOFError:note=''
            if note:
                result+=' Reviewer note: '+note;method='automatic + manual' if n!=6 else 'manual'
                fields = {5:['listed'],6:['listed','national_cert_member'],7:['status'],8:['federation_member','idp_listed','sirtfi','eccs_pass','rs_support']}[n]
                for field in fields:
                    try: value=input(field+' (yes/no/unknown; status: Not listed/Listed/Accredited/Certified/Other): ').strip()
                    except EOFError:value=''
                    if field=='status' and value in ['Not listed','Listed','Accredited','Certified','Other']:facts[field]=value
                    elif value.lower() in ['yes','no']:facts[field]=value.lower()=='yes'
                missing=not bool(facts)
                date=TODAY.isoformat()
            # Manual notes are never silently converted into verified boolean facts.
        verdict=compare(facts,claim,missing,n==4)
        rows.append(dict(check=n,name=name,result=result,verdict=verdict,measurement_date=date,checked_utc=dt.datetime.now(dt.timezone.utc).isoformat(),source=' | '.join(e['url'] for e in c.evidence[start:]) or PAGES[n],method=method,survey_answer=claim.get('answer',''),facts=facts,needs_review=missing))
    report(folder,a,rows)
    (folder/'evidence-index.json').write_text(json.dumps(c.evidence,indent=2))
    print('Saved report.html, results.csv, results.json and evidence in '+str(folder))
    return 0
if __name__=='__main__':
    try:sys.exit(main())
    except KeyboardInterrupt:print('\nCancelled.',file=sys.stderr);sys.exit(130)
