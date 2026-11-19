import assert from "node:assert/strict";
import test from "node:test";
import {downloadUrl} from "../src/lib/download-url";
const base="https://nrenreadiness.org";
test("public origin handles relative and legacy internal download URLs",()=>{
 for(const path of ["/tools/a.pdf","tools/a.pdf","http://0.0.0.0:3000/tools/a.pdf","http://localhost:3000/tools/a.pdf","http://127.0.0.1:3000/tools/a.pdf","http://[::1]:3000/tools/a.pdf"])
  assert.equal(downloadUrl(path,base).href,base+"/tools/a.pdf");
 assert.equal(downloadUrl("/a?download=1#page2",base).href,base+"/a?download=1#page2");
});
test("legitimate absolute links are retained",()=>{
 for(const url of ["https://nrenreadiness.org/a.pdf","https://github.com/example/repo","http://example.org/archive.pdf"]) assert.equal(downloadUrl(url,base).href,url);
});
test("unsafe links and missing public configuration fail closed",()=>{
 for(const url of ["javascript:alert(1)","data:text/html,test","file:///etc/passwd","//evil.test/a","https://user:pass@example.org","/\\evil.test","/bad\npath","/%0d%0aLocation:evil","https://example.org/%5cfoo"]) assert.throws(()=>downloadUrl(url,base),url);
 assert.throws(()=>downloadUrl("/a", ""));
});
test("retired wording is removed from existing editorial records", async()=>{
 const {currentPublicCopy}=await import('../src/lib/public-copy');
 assert.equal(currentPublicCopy('2026 baseline. Preliminary until the Phase 4 analysis is final.'),'2026 baseline.');
 assert.equal(currentPublicCopy('This is an ISIF Asia Fellowship project supported by the APNIC Foundation.'),'This is a project supported by the APNIC Foundation.');
});
