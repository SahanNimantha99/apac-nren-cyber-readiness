import { viewerResults } from "@/lib/viewer-data";
import { DOMAINS } from "@/lib/framework-data";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/session";
const cell=(v:unknown)=>'"'+String(v??"").replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
export async function GET(request:Request){
  const user=await requireUser(["ADMIN","VIEWER"]);const data=await viewerResults();const year=Number(new URL(request.url).searchParams.get("year"));
  const rows:unknown[][]=[["NREN","Country","Year","Index",...DOMAINS.map(d=>d.name)]];
  for(const n of data)for(const s of n.scores)if(!year||s.year===year)rows.push([n.name,n.country,s.year,s.overall,...DOMAINS.map(d=>s.domains[d.key])]);
  await audit(user.id,"viewer.export","approved-summary",{year:year||null});
  return new Response(rows.map(r=>r.map(cell).join(",")).join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=internal-nren-summary.csv","Cache-Control":"private, no-store"}});
}
