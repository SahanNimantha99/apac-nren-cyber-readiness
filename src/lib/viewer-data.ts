import "server-only";
import { db } from "./db";
import { requireUser } from "./session";
import { DOMAINS } from "./framework-data";

// VIEWER is an explicitly admin-granted, project-wide permission. It never
// changes public consent. Only approved assessments enter this read model.
export async function viewerResults() {
  await requireUser(["ADMIN", "VIEWER"]);
  const nrens = await db.nren.findMany({where:{active:true}, orderBy:{name:"asc"}, select:{
    id:true,name:true,fullName:true,country:true,
    submissions:{select:{status:true,round:{select:{year:true}}}},
    checks:{select:{checkKey:true,result:true,checkedAt:true}},
    scores:{orderBy:{round:{year:"asc"}},select:{roundId:true,overall:true,domainScores:true,published:true,round:{select:{year:true}}}},
  }});
  return nrens.map(n=>({name:n.name,fullName:n.fullName,country:n.country,checks:n.checks,
    participation:n.submissions.map(s=>({year:s.round.year,submitted:["SUBMITTED","RETURNED","APPROVED"].includes(s.status)})),
    scores:n.scores.filter(s=>n.submissions.some(a=>a.round.year===s.round.year&&a.status==="APPROVED")).map(s=>{
      const domains=JSON.parse(s.domainScores) as Record<string,number>;
      return {year:s.round.year,overall:s.overall,domains,published:s.published,
        recommendations:[...DOMAINS].sort((a,b)=>(domains[a.key]??5)-(domains[b.key]??5)).slice(0,3).map(d=>({domain:d.name,tip:d.tip}))};
    })}));
}
