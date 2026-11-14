import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMAINS} from '../src/lib/framework-data';
import {selectComparison,comparisonSlug,mayCompare} from '../src/lib/registry-comparison';
import catalog from '../services/registry-checker/survey-catalog.json';
const bank=DOMAINS.flatMap(d=>d.questions.map(q=>({code:q.code,text:q.text,options:JSON.stringify(q.options)})));
const sub=(year:number,status='APPROVED')=>({status,round:{year},answers:bank.map(q=>({questionCode:q.code,level:3}))});
const banks=new Map([2026,2027,2028,2030].map(y=>[y,bank]));
test('baseline, skipped years, latest approved and future years',()=>{
 assert.deepEqual(selectComparison([],banks),{status:'baseline'});
 for(const year of [2026,2027,2030])assert.equal(selectComparison([sub(year),sub(2026)],banks).year,year);
 assert.equal(selectComparison([sub(2027),sub(2028),sub(2026),sub(2030)],banks).year,2030);
});
test('pending, rejected, returned and incomplete newer assessments do not replace history',()=>{
 for(const status of ['SUBMITTED','RETURNED','REJECTED','DRAFT','NOT_STARTED'])assert.equal(selectComparison([sub(2027,status),sub(2026)],banks).year,2026);
 const partial=sub(2027);partial.answers.pop();assert.equal(selectComparison([partial,sub(2026)],banks).year,2026);
 const invalid=sub(2027);invalid.answers[0].level=6;assert.equal(selectComparison([invalid,sub(2026)],banks).year,2026);
});
test('year-specific mappings fail closed on wording/options changes without mixing years',()=>{
 for(const key of ['text','options']){
  const changed=bank.map(q=>q.code!=='4.1'?q:{...q,...(key==='text'?{text:'Different wording'}:{options:JSON.stringify(JSON.parse(q.options).reverse().map((o:{label:string},i:number)=>({...o,level:i+1})))})});
  const result=selectComparison([sub(2027),sub(2026)],new Map([[2026,bank],[2027,changed]]));assert.equal(result.year,2027);assert.match(result.responses![0]['4.1'].status!,/mapping unavailable/);assert.equal(result.responses![0]['4.1'].answer,'');assert.equal(result.responses![0]['4.2'].level,3);
 }
 assert.equal(selectComparison([sub(2027),sub(2026)],new Map([[2026,bank]])).year,2026);
});
test('all 27 identities and own-NREN role boundaries',()=>{
 assert.equal(catalog.length,27);
 for(const n of catalog){for(const name of [n.name,n.slug,n.fullName,...n.aliases])assert.equal(comparisonSlug(name),n.slug);
 assert.ok(mayCompare({id:'a',role:'ADMIN',nren:null},n.slug));
 for(const role of ['EDITOR','APPROVER']){assert.ok(mayCompare({id:'a',role,nren:{slug:n.slug}},n.slug));assert.equal(mayCompare({id:'a',role,nren:{slug:'other'}},n.slug),false);}
 assert.equal(mayCompare({id:'a',role:'VIEWER',nren:{slug:n.slug}},n.slug),false);
 }
});

test("2026 historical baseline may use partial question coverage without losing comparison",()=>{
 const bank=DOMAINS.flatMap(d=>d.questions).map(q=>({code:q.code,text:q.text,options:JSON.stringify(q.options)}));
 const answers=bank.filter(q=>!['4.2','2.1','5.3'].includes(q.code)).map(q=>({questionCode:q.code,level:3}));
 const result=selectComparison([{status:'APPROVED',round:{year:2026,isBaseline:true},answers}],new Map([[2026,bank]]));
 assert.equal(result.status,'available');
 assert.equal(result.responses![0]['4.2'].status,'Survey answer not scored');
 assert.equal(selectComparison([{status:'APPROVED',round:{year:2027},answers}],new Map([[2027,bank]])).status,'baseline');
});
