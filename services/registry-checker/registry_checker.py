#!/usr/bin/env python3
"""Passive NREN registry checker. Python 3.10+, standard library only."""
import argparse, csv, datetime as dt, html, json, re, sys, time, ipaddress
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlparse
from urllib.request import Request, urlopen

VERSION = '1.1.0'
TODAY = dt.datetime.now(dt.timezone.utc).date()
PAGES = {1:'https://bgp.he.net/',2:'https://stats.labs.apnic.net/rpki/',3:'https://dns.google/',4:'https://stats.labs.apnic.net/dnssec/',5:'https://www.first.org/members/teams/',6:'https://www.apcert.org/about/structure/members.html',7:'https://www.trusted-introducer.org/trusted-introducer/directory/',8:'https://technical.edugain.org/entities'}
NAMES = ['RPKI coverage','ROV measurement','Domain DNSSEC','Country DNSSEC context','FIRST membership','APCERT membership','Trusted Introducer','eduGAIN federation and IdP']
SOURCE_HOSTS = {'bgp.he.net','dns.google','cloudflare-dns.com','stat.ripe.net','stats.labs.apnic.net','dnsviz.net','api.first.org','www.apcert.org','www.trusted-introducer.org','trusted-introducer.org','technical.edugain.org'}
class Unavailable(Exception): pass

class Client:
    def __init__(self, folder, timeout=25):
        self.folder=folder; self.timeout=timeout; self.evidence=[]
    def get(self,url):
        # All URLs originate from fixed public sources, never an NREN system.
        if urlparse(url).scheme != 'https' or urlparse(url).hostname not in SOURCE_HOSTS:
            raise Unavailable('Unapproved source host')
        req=Request(url,headers={'User-Agent':'NREN-Registry-Checker/'+VERSION, 'Accept':'application/dns-json' if urlparse(url).hostname=='cloudflare-dns.com' else '*/*'})
        for attempt in range(2):
            try:
                with (self.opener.open(req,timeout=self.timeout) if hasattr(self,'opener') else urlopen(req,timeout=self.timeout)) as r:
                    b=r.read(30_000_001)
                    encoding=r.headers.get_content_charset() or ('iso-8859-1' if b'encoding="iso-8859-1"' in b[:150].lower() else 'utf-8-sig')
                if len(b)>30_000_000: raise Unavailable('Source exceeds 30 MB limit')
                name=f'evidence-{len(self.evidence)+1:03}.txt'
                (self.folder/name).write_bytes(b)
                self.evidence.append({'url':url,'file':name,'retrieved_utc':dt.datetime.now(dt.timezone.utc).isoformat()})
                return b.decode(encoding)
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

class SourceHTML(HTMLParser):
    """Read text and table cells without executing source scripts."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text=[]; self.tables=[]; self.table=None; self.row=None; self.cell=None
        self.hidden=0
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag in ('script','style'): self.hidden+=1
        if tag=='table':
            self.table={'id':attrs.get('id',''),'rows':[]}; self.tables.append(self.table)
        elif tag=='tr': self.row=[]
        elif tag in ('td','th'): self.cell=[]
        elif tag=='img' and self.cell is not None:
            self.cell.append(attrs.get('alt',''))
    def handle_endtag(self, tag):
        if tag in ('script','style'): self.hidden=max(0,self.hidden-1)
        if tag in ('td','th') and self.cell is not None:
            if self.row is not None:self.row.append(' '.join(' '.join(self.cell).split()))
            self.cell=None
        elif tag=='tr' and self.row is not None:
            if self.table is not None:self.table['rows'].append(self.row)
            self.row=None
        elif tag=='table':self.table=None
    def handle_data(self, data):
        if not self.hidden:
            self.text.append(data)
            if self.cell is not None:self.cell.append(data)

def rpki(c,a):
    page='https://bgp.he.net/'+a.asn
    doc=SourceHTML();doc.feed(c.get(page))
    text=' '.join(doc.text)
    if not re.search(r'\b'+re.escape(a.asn)+r'\b',text):raise Unavailable('HE ASN identity not found')
    counts={}
    for family in ('all','v4','v6'):
        counts[family]={}
        for key,label in (('total','Prefixes Originated'),('valid','RPKI Originated Valid'),('invalid','RPKI Originated Invalid')):
            values=re.findall(re.escape(label)+r'\s*\('+family+r'\)\s*:\s*([\d,]+)',text)
            if len(values)!=1:raise Unavailable('HE originated-prefix summary missing or ambiguous; no RIPE substitution')
            counts[family][key]=int(values[0].replace(',',''))
        v=counts[family];v['not_found']=v['total']-v['valid']-v['invalid']
        if v['not_found']<0:raise Unavailable('HE counts are inconsistent')
    if any(counts['all'][key]!=counts['v4'][key]+counts['v6'][key] for key in counts['all']):
        raise Unavailable('HE IPv4/IPv6 totals do not agree')
    details=[]
    for family in (4,6):
        tables=[t for t in doc.tables if t['id']==f'table_prefixes{family}']
        if not tables and counts[f'v{family}']['total']==0:continue
        if len(tables)!=1:raise Unavailable('HE prefix table missing; source layout may have changed')
        for row in tables[0]['rows']:
            if not row:continue
            match=re.search(r'([0-9a-fA-F:.]+/\d+)',row[0])
            if not match:continue
            prefix=ipaddress.ip_network(match[1],strict=True)
            if prefix.version!=family:raise Unavailable('HE prefix family mismatch')
            status='valid' if 'ROA Signed and Valid' in row[0] else 'invalid' if 'ROA Signed and Invalid' in row[0] else 'not_found'
            details.append({'prefix':str(prefix),'status':status})
        observed=[d for d in details if ipaddress.ip_network(d['prefix']).version==family]
        if len(observed)!=counts[f'v{family}']['total'] or any(sum(d['status']==k for d in observed)!=counts[f'v{family}'][k] for k in ('valid','invalid','not_found')):
            raise Unavailable('HE prefix rows and summary disagree; retry later')
    if len({d['prefix'] for d in details})!=len(details):raise Unavailable('Duplicate HE prefix rows')
    (c.folder/'prefix-results.json').write_text(json.dumps(details,indent=2))
    (c.folder/'prefix-summary.json').write_text(json.dumps(counts,indent=2))
    v=counts['all']
    if not v['total']:raise Unavailable('HE reports no originated prefixes; no coverage conclusion')
    facts={'all_valid':v['valid']==v['total'],'any_invalid':v['invalid']>0,'some_valid':v['valid']>0}
    return f"HE: {v['total']} originated prefixes; {v['valid']} valid, {v['invalid']} invalid, {v['not_found']} no ROA. IPv4 {counts['v4']['total']}; IPv6 {counts['v6']['total']}. HE observation; source measurement time not supplied.",facts,'',False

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
    age=(dt.datetime.now(dt.timezone.utc).date()-date).days
    stale=age>14 or age<0
    if kind==2:
        v=r['7']; pct=float(v['filter_rate'])
        if float(v['seen'])+float(v['filtered'])<=0:raise Unavailable('No ROV samples')
        if not 0<=pct<=100:raise Unavailable('Invalid APNIC filtering percentage')
        return f"APNIC I-ROV filtering {pct:.2f}% (7-day window). Measurement signal; does not prove local router policy.",{'filtering_percent':pct},r['date'],stale
    # Derive seven-day rate from daily COUNTS, not an average of percentages.
    wanted={date-dt.timedelta(days=i) for i in range(7)}
    selected={dt.date.fromisoformat(x['date']):x['1_day'] for x in rows if dt.date.fromisoformat(x['date']) in wanted}
    if set(selected)!=wanted:raise Unavailable('Incomplete seven-day country data')
    if any(v['seen']<0 or v['validating']<0 or v['partial_validating']<0 or v['validating']+v['partial_validating']>v['seen'] for v in selected.values()):raise Unavailable('Invalid country measurement counts')
    seen=sum(v['seen'] for v in selected.values())
    if seen<=0:raise Unavailable('No country samples')
    validating=100*sum(v['validating'] for v in selected.values())/seen
    mixed=100*sum(v['partial_validating'] for v in selected.values())/seen
    return f"Validating {validating:.2f}%; mixed {mixed:.2f}%; combined {validating+mixed:.2f}% (7-day counts, {seen} samples). Country context only.",{},r['date'],stale

def dns_query(c,base,name,kind,cd=False):
    data=c.json(base+'?'+urlencode({'name':name,'type':kind,'do':'true','cd':'true' if cd else 'false'}))
    if not isinstance(data,dict) or type(data.get('Status')) is not int or data.get('TC'):
        raise Unavailable('Incomplete DNS response')
    if data.get('CD',False) and not cd:raise Unavailable('Resolver disabled DNSSEC validation')
    questions=data.get('Question',[])
    types={'SOA':6,'DNSKEY':48,'DS':43}
    if not any(q.get('name','').lower().rstrip('.')==name and q.get('type')==types[kind] for q in questions):
        raise Unavailable('DNS response does not match the query')
    return data

def rr(data,kind,name,section='Answer'):
    return [r for r in data.get(section,[]) if r.get('type')==kind and r.get('name','').lower().rstrip('.')==name]

def dns_probe(c,a,base):
    domain=a.domain
    soa=dns_query(c,base,domain,'SOA')
    discovery=soa
    if soa['Status']==2:discovery=dns_query(c,base,domain,'SOA',True)
    if discovery['Status']!=0:raise Unavailable(f'DNS SOA lookup returned status {discovery["Status"]}; domain not established')
    # A hostname can inherit its zone's protection; identify that zone explicitly.
    zones=[r.get('name','').lower().rstrip('.') for section in ('Answer','Authority') for r in discovery.get(section,[]) if r.get('type')==6]
    zones=[z for z in zones if z and (domain==z or domain.endswith('.'+z))]
    if not zones:raise Unavailable('DNS zone apex not identified from SOA; no unsigned conclusion')
    zone=max(zones,key=len)
    if zone!=domain:soa=dns_query(c,base,zone,'SOA')
    keys=dns_query(c,base,zone,'DNSKEY',True)
    ds=dns_query(c,base,zone,'DS',True)
    if keys['Status']!=0 or ds['Status']!=0:raise Unavailable('DNSKEY or DS lookup failed; no unsigned conclusion')
    key_records=rr(keys,48,zone); ds_records=rr(ds,43,zone)
    # Empty/malformed JSON is not proof of a negative DNS answer.
    def negative(data):
        return any(r.get('type')==6 and (zone==r.get('name','').lower().rstrip('.') or zone.endswith('.'+r.get('name','').lower().rstrip('.'))) for r in data.get('Authority',[]))
    if (not key_records and not negative(keys)) or (not ds_records and not negative(ds)):
        raise Unavailable('DNS response lacks records or authoritative negative-answer evidence')
    signatures=[r for r in rr(keys,46,zone) if str(r.get('data','')).upper().startswith(('DNSKEY ','48 '))]
    signed=bool(key_records and signatures)
    secure=soa['Status']==0 and soa.get('AD') is True and bool(rr(soa,6,zone))
    facts={'linked':bool(ds_records)}
    if signed or secure:facts['signed']=True
    elif not key_records and not ds_records and soa['Status']==0 and rr(soa,6,zone):facts['signed']=False
    if secure:facts['secure']=True
    elif soa['Status']==0 and not soa.get('AD') and not ds_records:facts['secure']=False
    elif soa['Status']==2 and ds_records and signed:
        facts['secure']=False
    label='validated secure' if secure else 'signed; validating lookup failed (SERVFAIL)' if soa['Status']==2 and ds_records and signed else 'signed, no parent DS' if signed and not ds_records else 'unsigned' if facts.get('signed') is False else 'inconclusive'
    scope=f'{domain}; zone {zone}' if domain!=zone else zone
    return f"{scope}: {label}. DNSKEY {len(key_records)}; DNSKEY signatures {len(signatures)}; parent DS {len(ds_records)}; authenticated SOA {'yes' if secure else 'no'}. Live validating resolver: {urlparse(base).hostname}.",facts,dt.datetime.now(dt.timezone.utc).isoformat(),label=='inconclusive'

def dns(c,a):
    failures=[]
    for base in ('https://dns.google/resolve','https://cloudflare-dns.com/dns-query'):
        try:return dns_probe(c,a,base)
        except (Unavailable,KeyError,TypeError,ValueError) as e:failures.append(f'{urlparse(base).hostname}: {e}')
    raise Unavailable('DNSSEC lookup inconclusive. '+'; '.join(failures))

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

def apcert(c,a):
    doc=SourceHTML();doc.feed(c.get(PAGES[6]))
    tables=[t for t in doc.tables if t['rows'] and t['rows'][0]==['Team','Official Team Name','Economy']]
    if len(tables)!=1:raise Unavailable('APCERT operational-member table missing or ambiguous')
    rows=[{'team':r[0],'official_name':r[1],'economy':r[2]} for r in tables[0]['rows'][1:] if len(r)==3 and all(r)]
    if not rows:raise Unavailable('APCERT operational-member table empty')
    save_candidates(c,6,rows,a,['team','official_name'])
    found=exact(rows,a,['team','official_name'])
    if len(found)!=1:return 'No unique exact APCERT operational-member match for the supplied names. Review aliases; national CERT membership is separate.',{},'',True
    r=found[0]
    return f"APCERT operational member: {r['team']} — {r['official_name']} ({r['economy']}). Exact supplied-name match; national CERT membership is not inferred.",{'listed':True},'',False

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
    r=found[0];facts={'idp_listed':True}
    if str(r.get('sirtfi_status')) in ('0','1'):facts['sirtfi']=str(r['sirtfi_status'])=='1'
    if str(r.get('eccs_status')) in ('1','2','3'):facts['eccs_pass']=str(r['eccs_status'])=='1'
    sirtfi='asserted' if facts.get('sirtfi') is True else 'not asserted' if facts.get('sirtfi') is False else 'unknown'
    return f"IdP listed under {r.get('code')}; Sirtfi {sirtfi}; ECCS status {r.get('eccs_status') or 'unknown'} (1=OK, 2=warning, 3=error). Federation input: {a.federation or 'unspecified'}. R&S and federation membership require review.",facts,'',False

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
<footer>Sources: Hurricane Electric BGP Toolkit, APNIC Labs (re-use with attribution), Google/Cloudflare DNS, FIRST, APCERT, Trusted Introducer and eduGAIN. Measurement dates, source links and evidence are in the accompanying CSV/JSON. Membership names require identity review. No official benchmark score is assigned.</footer>'''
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
    functions={1:rpki,2:lambda c,a:apnic(c,a,2),3:dns,4:lambda c,a:apnic(c,a,4),5:first,6:apcert,7:ti,8:edugain}
    for n,name in enumerate(NAMES,1):
        print(f'{n}/8 {name} ...',flush=True);start=len(c.evidence)
        try:
            result,facts,date,missing=functions[n](c,a)
        except (Unavailable,KeyError,TypeError,ValueError) as e:result,facts,date,missing=(str(e),{},'',True)
        method='automatic';claim=claims.get(str(n),{})
        if n>=5 and (missing or n==8) and not a.non_interactive:
            print(result+'\nReview: '+PAGES[n])
            if n==8:print('Federation page: https://technical.edugain.org/status\nRecord R&S, federation status and ECCS details; no active tests.')
            try:note=input('Enter reviewed finding (Enter to leave unresolved): ').strip()
            except EOFError:note=''
            if note:
                result+=' Reviewer note: '+note;method='automatic + manual'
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
