"""Shared local and hosted UI for the passive NREN Registry Checker."""
import argparse, csv, datetime as dt, html, io, json, os, re, secrets, shutil, threading, time, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlparse
from urllib.request import build_opener, HTTPRedirectHandler
from flask import Flask, abort, jsonify, render_template, request, send_file, session, g
import registry_checker as core
import survey

FIELDS={5:['listed'],6:['listed','national_cert_member'],7:['status'],8:['federation_member','idp_listed','sirtfi','eccs_pass','rs_support']}
ALLOWED={'stat.ripe.net','stats.labs.apnic.net','dnsviz.net','api.first.org','www.trusted-introducer.org','trusted-introducer.org','technical.edugain.org'}
class RestrictedRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        p=urlparse(newurl)
        if p.scheme!='https' or p.hostname not in ALLOWED:raise core.Unavailable('Redirect outside approved public sources')
        return super().redirect_request(req,fp,code,msg,headers,newurl)
class WebClient(core.Client):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs);self.deadline=time.monotonic()+600
    def get(self,url):
        if time.monotonic()>self.deadline:raise core.Unavailable('Run time limit reached; remaining checks need review')
        if urlparse(url).scheme!='https':raise core.Unavailable('HTTPS required')
        # Reuse core retrieval with a dedicated opener, never globally patch network calls.
        return super().get(url)

# Core supports an instance opener so hosted redirects cannot leave the source allowlist.
def validate(data):
    if not isinstance(data,dict):raise ValueError('Expected form data')
    vals={k:str(data.get(k,'')).strip() for k in ['name','asn','domain','country','csirt','federation','idp']}
    if any(len(v)>500 for v in vals.values()):raise ValueError('An input is too long (maximum 500 characters)')
    if not vals['name']:raise ValueError('Enter the NREN name')
    num=vals['asn'].upper().removeprefix('AS')
    if not num.isdigit() or not 1<=int(num)<=4294967295:raise ValueError('Enter a valid ASN, such as AS38229')
    vals['asn']='AS'+str(int(num));vals['domain']=vals['domain'].lower().rstrip('.');vals['country']=vals['country'].upper()
    if not re.fullmatch(r'(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}',vals['domain']):raise ValueError('Enter a domain such as learn.ac.lk, without https://')
    if not re.fullmatch('[A-Z]{2}',vals['country']):raise ValueError('Enter a two-letter country code, such as LK')
    aliases=data.get('aliases',[])
    if not isinstance(aliases,list) or len(aliases)>20 or any(not isinstance(x,str) or len(x)>200 for x in aliases):raise ValueError('Use up to 20 aliases, each up to 200 characters')
    vals['aliases']=list(dict.fromkeys(x.strip() for x in aliases if x.strip()))
    return SimpleNamespace(**vals),{}

def create_app(result_root=None,runner=None):
    app=Flask(__name__)
    hosted=os.environ.get('NREN_MODE')=='hosted'
    key=os.environ.get('NREN_SECRET_KEY')
    if hosted and (not key or len(key)<32):raise RuntimeError('Hosted mode requires NREN_SECRET_KEY of at least 32 random characters')
    app.config.update(SECRET_KEY=key or secrets.token_hex(32),MAX_CONTENT_LENGTH=32*1024,SESSION_COOKIE_NAME='nren_checker_session',SESSION_COOKIE_PATH='/registry-checker',SESSION_COOKIE_HTTPONLY=True,SESSION_COOKIE_SAMESITE='Lax',SESSION_COOKIE_SECURE=hosted)
    root=Path(result_root or os.environ.get('NREN_RESULTS_DIR','ui-results'));root.mkdir(parents=True,exist_ok=True)
    jobs={};lock=threading.RLock();pool=ThreadPoolExecutor(max_workers=max(1, min(2, int(os.environ.get("NREN_JOB_WORKERS", "2")))))
    app.extensions['jobs']=jobs;app.extensions['job_lock']=lock
    def cleanup():
        # Expired run data is deleted only from this app-owned results directory.
        now=time.time()
        for path in root.iterdir():
            if path.is_dir() and re.fullmatch(r'[A-Za-z0-9_-]{32}',path.name) and path.name not in jobs and now-path.stat().st_mtime>86400:
                shutil.rmtree(path,ignore_errors=True)
        for jid,j in list(jobs.items()):
            if now-j['created']>86400 and j['state'] not in ['queued','running']:
                shutil.rmtree(j['folder'],ignore_errors=True);del jobs[jid]
    @app.before_request
    def guard():
        g.identity=survey.principal(request.headers.get('X-NREN-Identity',''))
        with lock:cleanup()
        session.setdefault('owner',secrets.token_urlsafe(32));session.setdefault('csrf',secrets.token_urlsafe(32))
        if request.method=='POST' and not secrets.compare_digest(request.headers.get('X-CSRF-Token',''),session['csrf']):abort(403)
    @app.after_request
    def headers(resp):
        resp.headers['Cache-Control']='no-store';resp.headers['X-Content-Type-Options']='nosniff';resp.headers['Referrer-Policy']='no-referrer'
        resp.headers['Content-Security-Policy']="default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        return resp
    @app.get('/')
    def index():return render_template('index.html',csrf=session['csrf'],hosted=hosted,signed_in=bool(g.identity),fields=FIELDS,names=core.NAMES)
    def owned(jid):
        with lock:
            j=jobs.get(jid)
            if not j or j['owner']!=session['owner']:abort(404)
            if j.get('principal') and (not g.identity or g.identity['uid']!=j['principal']):abort(404)
            if j.get('survey_slug') and g.identity['role']!='ADMIN' and g.identity.get('slug')!=j['survey_slug']:abort(404)
            return j
    def execute(j):
        with lock:j['state']='running'
        try:
            a=j['args'];c=WebClient(j['folder'],15);c.opener=build_opener(RestrictedRedirect())
            functions={1:core.rpki,2:lambda c,a:core.apnic(c,a,2),3:core.dns,4:lambda c,a:core.apnic(c,a,4),5:core.first,7:core.ti,8:core.edugain}
            for n,name in enumerate(core.NAMES,1):
                with lock:j['progress']=f'{n}/8: {name}'
                start=len(c.evidence)
                try:
                    result,facts,date,missing=functions[n](c,a) if n!=6 else ('Review APCERT membership using every supplied alias. National CERT membership is separate from NREN membership.',{},'',True)
                except (core.Unavailable,OSError,ValueError,KeyError,TypeError) as e:result,facts,date,missing=(str(e),{},'',True)
                row=dict(check=n,name=name,result=result,facts=facts,measurement_date=date,needs_review=missing,checked_utc=dt.datetime.now(dt.timezone.utc).isoformat(),source=' | '.join(e['url'] for e in c.evidence[start:]) or core.PAGES[n],method='manual' if n==6 else 'automatic',survey_answer=survey.describe(j['survey'],n)['answer'],survey_status=survey.describe(j['survey'],n)['status'],survey_question=survey.CODES.get(n,''),survey_year=j['survey'].get('year'),survey_source=j['survey'].get('source',''),survey_response_count=len(j['survey'].get('responses',[])))
                row['verdict']=survey.comparison(j['survey'],n,facts,missing)
                candidate_file=j['folder']/f'candidates-{n}.json'
                row['candidates']=json.loads(candidate_file.read_text()) if candidate_file.exists() else []
                with lock:j['rows'].append(row)
            (j['folder']/'evidence-index.json').write_text(json.dumps(c.evidence,indent=2))
            with lock:
                write_reports(j);j['state']='complete';j['progress']='Checks complete. Review unresolved records below.'
        except Exception:
            with lock:j['state']='error';j['progress']='The run could not finish. Please retry; completed findings remain visible.'
            app.logger.exception('Checker job failed')
    def write_reports(j):
        core.report(j['folder'],j['args'],j['rows'])
        details=[];esc=html.escape
        for r in j['rows']:
            links=''.join('<li><a href="'+esc(u,quote=True)+'">'+esc(u)+'</a></li>' for u in r['source'].split(' | ') if urlparse(u).scheme=='https')
            details.append(f'<section><h2>{r["check"]}. {esc(r["name"])}</h2><p>{esc(r["result"])}</p><p>Comparison: {esc(r["verdict"])}. Method: {esc(r["method"])}.</p><p>Measurement date: {esc(r["measurement_date"] or "Not supplied")}. Retrieved: {esc(r["checked_utc"])}.</p><p>Survey answer ({r.get("survey_year") or "no eligible year"}): {esc(r["survey_answer"] or r.get("survey_status", "Not supplied"))}</p><pre>{esc(json.dumps(r["facts"],indent=2))}</pre><ul>{links}</ul></section>')
        body='<!doctype html><meta charset="utf-8"><title>NREN detailed report</title><style>body{font:16px Calibri,Arial;max-width:900px;margin:40px auto;color:#22453B;padding:20px}h1{background:#3A6B5C;color:white;padding:20px}section{border-top:1px solid #B7CDBE;padding:16px 0}a,pre{overflow-wrap:anywhere;white-space:pre-wrap}@media print{section{break-inside:avoid}}</style><h1>'+esc(j['args'].name)+' | Detailed registry report</h1><p>'+esc(core.VERSION)+' | Self-assessment; manual findings are entered by the user.</p>'+''.join(details)
        (j['folder']/'detailed-report.html').write_text(body,encoding='utf-8')
    @app.post('/api/runs')
    def start():
        try:a,_=validate(request.get_json())
        except (ValueError,TypeError) as e:return jsonify(error=str(e)),400
        with lock:
            active=[j for j in jobs.values() if j['state'] in ['queued','running']]
            if len(active)>=8 or any(j['owner']==session['owner'] for j in active):return jsonify(error='A run is already active or the service is busy. Please wait.'),429
            jid=secrets.token_urlsafe(24);folder=root/jid;folder.mkdir()
            j=dict(id=jid,owner=session['owner'],args=a,survey=survey.lookup(a,g.identity,(request.get_json() or {}).get('_survey')),principal=g.identity['uid'] if g.identity else None,folder=folder,rows=[],created=time.time(),state='queued',progress='Waiting to start')
            j['survey_slug']=survey.match_nren(a.name)['slug'] if j['survey']['status']=='available' else None
            jobs[jid]=j
            pool.submit(runner or execute,j)
        return jsonify(id=jid),202
    @app.get('/api/runs/<jid>')
    def status(jid):
        j=owned(jid)
        with lock:return jsonify(id=jid,state=j['state'],progress=j['progress'],rows=j['rows'],survey_year=j['survey'].get('year'),survey_status=j['survey']['status'],survey_source=j['survey'].get('source',''),aliases=[j['args'].name,j['args'].csirt,*j['args'].aliases])
    @app.post('/api/runs/<jid>/review/<int:number>')
    def review(jid,number):
        j=owned(jid)
        if number not in FIELDS:abort(400)
        data=request.get_json() or {}
        if not isinstance(data,dict):return jsonify(error='Invalid review'),400
        note=str(data.get('note','')).strip();facts={}
        if not note or len(note)>2000:return jsonify(error='Enter a review note (maximum 2000 characters).'),400
        for field in FIELDS[number]:
            v=data.get(field,'')
            if not v:continue
            if field=='status' and v in ['Not listed','Listed','Accredited','Certified','Other']:facts[field]=v
            elif field!='status' and v in ['yes','no']:facts[field]=v=='yes'
            else:return jsonify(error='Invalid review value'),400
        with lock:
            if j['state']!='complete':return jsonify(error='Wait for the checks to finish.'),409
            r=j['rows'][number-1]
            r.setdefault('automatic_result',r['result']);r.setdefault('automatic_facts',dict(r['facts']))
            r['facts']={**r['automatic_facts'],**facts};r['result']=r['automatic_result']+' Reviewer note: '+note
            r['reviewed_utc']=dt.datetime.now(dt.timezone.utc).isoformat();r['method']='automatic + manual' if number!=6 else 'manual'
            r['needs_review']=not bool(r['facts']);r['verdict']=survey.comparison(j['survey'],number,r['facts'],r['needs_review'])
            write_reports(j)
        return jsonify(ok=True)
    @app.get('/api/runs/<jid>/download/<kind>')
    def download(jid,kind):
        j=owned(jid)
        if j['state']!='complete':abort(409)
        mapping={'report':'detailed-report.html','summary':'report.html','csv':'results.csv','json':'results.json'}
        with lock:
            if kind=='zip':
                b=io.BytesIO()
                with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
                    for p in j['folder'].iterdir():
                        if p.is_file():z.write(p,p.name)
                b.seek(0);return send_file(b,as_attachment=True,download_name='NREN-results.zip',mimetype='application/zip')
            if kind not in mapping:abort(404)
            # Read under the lock to prevent partial downloads while a review is saved.
            return send_file(io.BytesIO((j['folder']/mapping[kind]).read_bytes()),as_attachment=True,download_name=mapping[kind])
    return app

if __name__=='__main__':
    from waitress import serve
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=8765);p.add_argument('--host',default='127.0.0.1');a=p.parse_args()
    print(f'Registry checker service listening on {a.host}:{a.port}')
    from werkzeug.middleware.dispatcher import DispatcherMiddleware
    from werkzeug.wrappers import Response
    application=DispatcherMiddleware(Response('Not found',status=404),{'/registry-checker':create_app()})
    serve(application,host=a.host,port=a.port,threads=max(2, min(8, int(os.environ.get("NREN_HTTP_THREADS", "8")))))
