// Tests the real proxy route with a controlled session lookup and upstream response.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { NextRequest } from 'next/server.js';

const dir = await mkdtemp(path.join(process.cwd(), '.registry-test-'));
const originalFetch = globalThis.fetch;
const originalSecret = process.env.SESSION_SECRET;
const originalUrl = process.env.REGISTRY_CHECKER_URL;
try {
  const outfile = path.join(dir, 'route.mjs');
  await build({
    entryPoints: ['src/app/registry-checker/[[...path]]/route.ts'], outfile,
    bundle: true, platform: 'node', format: 'esm', packages: 'external',
    plugins: [{ name: 'test-session', setup(builder) {
      builder.onResolve({ filter: /^@\/lib\/session$/ }, () => ({ path: 'session', namespace: 'test' }));
      builder.onResolve({filter:/^@\/lib\/db$/},()=>({path:'db',namespace:'test-db'}));
      builder.onLoad({filter:/.*/,namespace:'test-db'},()=>({contents:'export const db={nren:{findUnique:async()=>({id:"nren-1"})},submission:{findMany:async()=>[]},question:{findMany:async()=>[]}};'}));
      builder.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
        contents: 'export async function getCurrentUser() { if(globalThis.registryTestFailure) throw Error("database unavailable"); return globalThis.registryTestUser; }',
      }));
    }}],
  });
  const { GET, POST } = await import(pathToFileURL(outfile));
  process.env.SESSION_SECRET = 'test-only-proxy-secret-at-least-32-characters';
  process.env.REGISTRY_CHECKER_URL = 'http://127.0.0.1:8765';
  const signingSecret = process.env.NREN_SURVEY_SECRET || process.env.SESSION_SECRET;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), ...options };
    return new Response('response bytes', { headers: {
      'set-cookie': 'nren_checker_session=test; HttpOnly; Path=/registry-checker; SameSite=Lax',
      'content-length':'999', 'content-encoding':'gzip',
    }});
  };
  const request = (method='GET') => new NextRequest('http://localhost:3000/registry-checker/api/runs', {
    method, headers: { 'X-NREN-Identity':'forged', 'X-CSRF-Token':'csrf-value',
      cookie: 'nren_session=private-login; nren_checker_session=checker-cookie', 'content-type':'application/json' },
    ...(method==='POST' ? { body:'{"name":"LEARN"}' } : {}),
  });
  const context = { params:Promise.resolve({path:['api','runs']}) };
  globalThis.registryTestUser = null;
  const publicResult = await GET(request(), context);
  assert.equal(captured.headers.get('x-nren-identity'), null);
  assert.equal(captured.headers.get('cookie'), 'nren_checker_session=checker-cookie');
  assert.equal(captured.headers.get('x-csrf-token'), 'csrf-value');
  assert.equal(publicResult.headers.get('cache-control'), 'no-store');
  assert.equal(publicResult.headers.get('content-encoding'), null);
  assert.equal(publicResult.headers.get('content-length'), null);
  assert.match(publicResult.headers.get('set-cookie'), /Path=\/registry-checker/);
  assert.equal(await publicResult.text(), 'response bytes');

  globalThis.registryTestUser = { id:'user-1', role:'EDITOR', nren:{slug:'learn'} };
  await POST(request('POST'),context);
  const [body, signature] = captured.headers.get('x-nren-identity').split('.');
  assert.equal(signature,createHmac('sha256',signingSecret).update(body).digest('hex'));
  const payload = JSON.parse(Buffer.from(body,'base64url').toString());
  assert.equal(payload.uid,'user-1');
  assert.equal(payload.slug,'learn');
  assert.equal(payload.role,'EDITOR');
  assert.ok(payload.exp > Date.now()/1000 && payload.exp < Date.now()/1000+61);
  const forwarded=JSON.parse(captured.body);assert.equal(forwarded.name,'LEARN');
  const [snapshot,signature2]=forwarded._survey.split('.');
  assert.equal(signature2,createHmac('sha256',signingSecret).update('registry-comparison.'+snapshot).digest('hex'));
  assert.equal(JSON.parse(Buffer.from(snapshot,'base64url').toString()).survey.status,'baseline');
  globalThis.registryTestUser=null;
  await POST(new NextRequest('http://localhost:3000/registry-checker/api/runs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'LEARN',_survey:forwarded._survey})}),context);
  assert.equal(JSON.parse(captured.body)._survey,undefined);
  assert.equal(captured.url,'http://127.0.0.1:8765/registry-checker/api/runs');

  globalThis.registryTestFailure = true;
  await GET(request(),context);
  assert.equal(captured.headers.get('x-nren-identity'),null);
  globalThis.registryTestFailure = false;
  globalThis.fetch = async () => { throw Error('offline'); };
  assert.equal((await GET(request(),context)).status,502);

  // Keep Python's public option copy in sync with the canonical website questionnaire.
  await build({entryPoints:['src/lib/framework-data.ts'],outfile:path.join(dir,'framework.mjs'),platform:'node',format:'esm'});
  const { DOMAINS } = await import(pathToFileURL(path.join(dir,'framework.mjs')));
  const expected = Object.fromEntries(DOMAINS.flatMap(d=>d.questions).map(q=>[q.code,q.options.map(o=>o.label)]));
  assert.deepEqual(JSON.parse(await readFile('services/registry-checker/survey-options.json','utf8')),expected);
  console.log('Proxy tests passed: identity signing, spoof rejection, cookie filtering, CSRF forwarding, response headers, POST forwarding, database/service outages, canonical survey options.');
} finally {
  globalThis.fetch = originalFetch;
  if(originalSecret===undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET=originalSecret;
  if(originalUrl===undefined) delete process.env.REGISTRY_CHECKER_URL; else process.env.REGISTRY_CHECKER_URL=originalUrl;
  delete globalThis.registryTestUser;
  delete globalThis.registryTestFailure;
  await rm(dir,{recursive:true,force:true});
}
