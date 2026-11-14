"""Local test server only; excluded from production image contexts."""
import os,sys
from pathlib import Path
from urllib.parse import urlparse
if urlparse(os.environ.get('DATABASE_URL','')).path!='/nren_workbook_test' or urlparse(os.environ.get('SITE_URL','')).hostname!='127.0.0.1':raise SystemExit('Disposable localhost tests only')
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'services/registry-checker'))
import app
from werkzeug.middleware.dispatcher import DispatcherMiddleware
from werkzeug.wrappers import Response
from waitress import serve
def unavailable(self,url):raise app.core.Unavailable('Synthetic offline public-source fixture')
app.WebClient.get=unavailable
serve(DispatcherMiddleware(Response('Not found',status=404),{'/registry-checker':app.create_app()}),host='127.0.0.1',port=8778,threads=4)
