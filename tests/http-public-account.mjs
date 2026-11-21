// Exercise the real HTTP responses before hydration, including signed checker requests.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const base = process.env.SITE_URL;
assert.equal(new URL(process.env.DATABASE_URL).pathname, "/nren_workbook_test");
assert.equal(new URL(base).hostname, "127.0.0.1");
const db = new PrismaClient();
const key = new TextEncoder().encode(process.env.SESSION_SECRET);
const routes = ["/about", "/registry-checker"];
const added = [];
async function cookie(user, stage) {
  const token = await new SignJWT({uid:user.id, sv:user.sessionVersion, stage})
    .setProtectedHeader({alg:"HS256"}).setExpirationTime("5m").sign(key);
  return "nren_session=" + token;
}
async function check(path, session, expected) {
  const response = await fetch(base + path, {headers: {cookie:session}});
  assert.equal(response.status,200,path);
  const html = await response.text();
  const header = html.match(/<header class="nren-header">([\s\S]*?)<\/header>/)?.[1];
  assert.ok(header, "Missing public header on " + path);
  if (expected) {
    assert.ok(header.includes(expected.name), path);
    assert.ok(header.includes(`href="${expected.href}" class="nh-portal"`),path);
    assert.ok(header.includes(expected.label),path);
    assert.ok(header.includes('action="/account/sign-out" method="post"'),path);
    assert.doesNotMatch(header,/portal\/login/);
  } else {
    assert.match(header,/href="\/portal\/login">Sign In/);
    assert.doesNotMatch(header,/nh-account|nh-portal/);
  }
  if (path === "/registry-checker") {
    assert.equal(response.headers.get("referrer-policy"),"same-origin");
    assert.match(html,/id="assessment"/);
    if (expected) assert.doesNotMatch(html,/href="\/portal\/login"/);
    assert.match(response.headers.get("set-cookie") || "",/nren_checker_session/);
    assert.match(response.headers.get("content-security-policy") || "",/frame-ancestors 'none'/);
    assert.ok(!html.includes("<!--nren-public-header-->"));
  }
}
try {
  for (const route of routes) await check(route,"",null);
  // The navigation proxy must preserve Flask's session cookie, CSRF token,
  // result ownership and downloads. CI runs with synthetic offline registry sources.
  const checker = base + "/registry-checker";
  const page = await fetch(checker);
  const checkerCookie = page.headers.get("set-cookie").split(";")[0];
  const csrf = (await page.text()).match(/name="csrf-token" content="([^"]+)"/)[1];
  const created = await fetch(checker + "/api/runs", {
    method:"POST", headers:{"content-type":"application/json", "x-csrf-token":csrf, cookie:checkerCookie},
    body:JSON.stringify({name:"LEARN",asn:"AS38229",domain:"learn.ac.lk",country:"LK",aliases:[]}),
  });
  assert.equal(created.status,202);
  const {id} = await created.json();
  const run = checker + "/api/runs/" + id;
  let result;
  for (let attempt = 0; attempt < 100; attempt++) {
    result = await (await fetch(run,{headers:{cookie:checkerCookie}})).json();
    if (result.state === "complete") break;
    await new Promise(resolve => setTimeout(resolve,100));
  }
  assert.equal(result.state,"complete");
  assert.equal(result.rows.length,8);
  for (const kind of ["report","summary","csv","json","zip"]) {
    const download = await fetch(run + "/download/" + kind,{headers:{cookie:checkerCookie}});
    assert.equal(download.status,200);
    assert.ok((await download.arrayBuffer()).byteLength);
  }
  assert.equal((await fetch(run)).status,404);
  console.log("Passed proxy-to-Flask job, eight findings, five downloads and ownership.");

  for (const [role,label,href] of [
    ["ADMIN","Admin Portal","/portal/admin"], ["EDITOR","NREN Editor Portal","/portal"],
    ["APPROVER","NREN Approver Portal","/portal"], ["VIEWER","Project Viewer Portal","/portal/viewer"],
  ]) {
    const user = await db.user.create({data:{email:randomUUID()+"@example.invalid",role,status:"ACTIVE",name:"HTTP "+role,passwordHash:"disabled"}});
    added.push(user.id);
    const pending = await cookie(user,"mfa"), full = await cookie(user,"full");
    for (const route of routes) {
      await check(route,pending,null);
      await check(route,full,{name:user.name,label,href});
    }
    const post = origin => fetch(base + "/account/sign-out",{method:"POST",headers:{origin,cookie:full},redirect:"manual"});
    assert.equal((await post("https://other.invalid")).status,403);
    const logout = await post(base);
    assert.equal(logout.status,303);
    assert.match(logout.headers.get("set-cookie") || "", /nren_session=;/);
    assert.equal(logout.headers.get("location"),"/portal/login");
    await db.user.update({where:{id:user.id},data:{sessionVersion:{increment:1}}});
    for (const route of routes) await check(route,full,null);
    console.log("Passed served React and Flask documents, MFA boundary, logout and revocation:", role);
  }
} finally {
  await db.user.deleteMany({where:{id:{in:added}}});
  await db.$disconnect();
}
