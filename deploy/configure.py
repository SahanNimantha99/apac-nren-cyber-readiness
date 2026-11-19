#!/usr/bin/env python3
"""Interactive configuration. Refuses to overwrite production secrets."""
import argparse,getpass,os,re,secrets
from pathlib import Path
from urllib.parse import quote
root=Path(__file__).resolve().parent.parent
p=argparse.ArgumentParser();p.add_argument('--fresh',action='store_true',help='Only for an empty project without existing users or encrypted data');args=p.parse_args()
target=root/'.env.production'
if target.exists():raise SystemExit('.env.production already exists. Edit it carefully; do not regenerate its keys.')
def ask(label,default='',secret=False):
    value=(getpass.getpass(label+': ') if secret else input(label+(f' [{default}]' if default else '')+': ')).strip() or default
    if not value or any(c in value for c in "'\n\r"):raise SystemExit('Empty values, apostrophes and line breaks are not supported. Nothing saved.')
    return value
values={'COMPOSE_PROJECT_NAME':'nren-production'}
values['DOMAIN']=ask('Domain name (no https://)')
if not re.fullmatch(r'[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}',values['DOMAIN']):raise SystemExit('Invalid domain')
values['ACME_EMAIL']=ask('Certificate contact email')
tag=ask('Image release tag','release1')
if not re.fullmatch(r'[a-zA-Z0-9_.-]+',tag):raise SystemExit('Invalid tag')
for kind in ['APP','OPS','CHECKER']:values[kind+'_IMAGE']='nren-'+kind.lower()+':'+tag
values.update(POSTGRES_USER='nren',POSTGRES_DB='nren_readiness',POSTGRES_PASSWORD=secrets.token_hex(32))
values['DATABASE_URL']=f"postgresql://nren:{values['POSTGRES_PASSWORD']}@db:5432/nren_readiness?schema=public&connection_limit=3&pool_timeout=20"
for key in ['SESSION_SECRET','ENCRYPTION_KEY']:
    values[key]=secrets.token_hex(32) if args.fresh else ask('Paste your EXISTING '+key,secret=True)
    if len(values[key])<32:raise SystemExit(key+' must have at least 32 characters')
checker_key='' if args.fresh else getpass.getpass('Existing REGISTRY_CHECKER_SECRET (Enter only if never configured locally): ').strip()
if checker_key and (len(checker_key)<32 or any(c in checker_key for c in "'\n\r")):
    raise SystemExit('Invalid checker secret')
values['REGISTRY_CHECKER_SECRET']=checker_key or secrets.token_hex(32)
values['SMTP_HOST']=ask('SMTP host');values['SMTP_PORT']=ask('SMTP port','465')
if values['SMTP_PORT'] not in ('465','587'):raise SystemExit('Use authenticated TLS SMTP on port 465 or 587')
values['SMTP_SECURE']='true' if values['SMTP_PORT']=='465' else 'false'
values['SMTP_USER']=ask('SMTP username');values['SMTP_PASS']=ask('SMTP password',secret=True)
values['MAIL_FROM']=ask('Verified sender address (email only)')
fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as f:f.write(''.join(f"{k}='{v}'\n" for k,v in values.items()))
print('Created .env.production with mode 600. Back it up securely; it contains the encryption keys.')
