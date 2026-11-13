import { viewerResults } from "@/lib/viewer-data";
import { DOMAINS } from "@/lib/framework-data";
import { DomainBars, TrendChart } from "@/components/scores";
export const metadata={title:"Project viewer"};
export default async function Viewer({searchParams}:{searchParams:Promise<{year?:string;nren?:string}>}) {
  const data=await viewerResults();const sp=await searchParams;
  const years=[...new Set(data.flatMap(n=>[...n.scores.map(s=>s.year),...n.participation.map(p=>p.year)]))].sort();
  const year=years.includes(Number(sp.year))?Number(sp.year):years.at(-1);
  const selected=data.find(n=>n.name===sp.nren);
  return <div className="space-y-6"><div><h1 className="h1">NREN results &amp; history</h1><p className="mt-2 text-muted">Authorised internal view. Named results are confidential; your access does not change public publication consent.</p></div>
    <form className="flex flex-wrap gap-3 items-end" method="get"><div><label className="label" htmlFor="year">Year</label><select id="year" name="year" className="input" defaultValue={year}>{years.map(y=><option key={y}>{y}</option>)}</select></div>
    <div><label className="label" htmlFor="nren">NREN</label><select id="nren" name="nren" className="input" defaultValue={selected?.name||""}><option value="">All NRENs</option>{data.map(n=><option key={n.name}>{n.name}</option>)}</select></div><button className="btn-primary">View</button><a href={`/portal/viewer/export${year?`?year=${year}`:""}`} className="btn-secondary">Download summary CSV</a></form>
    {!year?<p className="card">No assessment rounds available.</p>:<div className="card overflow-x-auto"><table className="table"><thead><tr><th>NREN</th><th>Index</th><th>Change</th>{DOMAINS.map(d=><th key={d.key}>{d.short}</th>)}</tr></thead><tbody>{data.filter(n=>!selected||n.name===selected.name).map(n=>{
      const score=n.scores.find(s=>s.year===year),prev=n.scores.find(s=>s.year===year-1);
      return <tr key={n.name}><th>{n.name}<span className="block text-xs font-normal text-muted">{n.country}</span></th>{score?<><td>{score.overall.toFixed(1)}<span className="block text-xs">{score.published?"Published":"Approved; not published"}</span></td><td>{prev?(score.overall-prev.overall).toFixed(1):"–"}</td>{DOMAINS.map(d=><td key={d.key}>{score.domains[d.key]?.toFixed(1)??"–"}</td>)}</>:<td colSpan={9}>{n.participation.some(p=>p.year===year&&p.submitted)?"Survey submitted; awaiting approved results":"Survey not submitted"}</td>}</tr>;
    })}</tbody></table></div>}
    {selected&&<><h2 className="h2">{selected.fullName}</h2>{selected.scores.find(s=>s.year===year)&&<div className="card"><DomainBars domains={selected.scores.find(s=>s.year===year)!.domains}/><h3 className="h2 mt-6">Recommended improvements</h3><ul className="mt-3 space-y-3">{selected.scores.find(s=>s.year===year)!.recommendations.map(r=><li key={r.domain}><strong>{r.domain}:</strong> {r.tip}</li>)}</ul></div>}
    {selected.scores.length>1&&<div className="card"><h3 className="h2">Year-on-year history</h3><TrendChart years={selected.scores.map(s=>s.year)} series={[{name:selected.name,values:Object.fromEntries(selected.scores.map(s=>[s.year,s.overall]))}]}/></div>}
    <div className="card"><h3 className="h2">Technical check summaries</h3><ul className="mt-3 space-y-2">{selected.checks.map(c=><li key={c.checkKey}>{c.checkKey}: {c.result} · {c.checkedAt.toLocaleDateString("en-GB")}</li>)}</ul>{!selected.checks.length&&<p>No checks recorded.</p>}</div></>}
  </div>;
}
