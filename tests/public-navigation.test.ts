import test from "node:test";
import assert from "node:assert/strict";
import { accountFor, headerContent } from "../src/lib/public-navigation";

test("public renderers show only Sign In for anonymous and unsupported accounts", () => {
  for (const account of [null, accountFor({ name: "Test", role: "UNKNOWN" })]) {
    for (const page of ["/about", "/registry-checker/"]) {
      const html = headerContent(page, account);
      assert.match(html, /href="\/portal\/login">Sign In/);
      assert.doesNotMatch(html, /nh-account|nh-portal|Sign Out/);
    }
  }
});

test("role destinations match the authorized dashboards in both renderers", () => {
  for (const [role, destination, label] of [
    ["ADMIN","/portal/admin","Admin Portal"], ["EDITOR","/portal","NREN Editor Portal"],
    ["APPROVER","/portal","NREN Approver Portal"], ["VIEWER","/portal/viewer","Project Viewer Portal"],
  ]) {
    const account = accountFor({ role, name: 'Anne <Ops> & "Team"' });
    for (const page of ["/tools", "/registry-checker"]) {
      const html = headerContent(page, account);
      assert.ok(html.includes(`href="${destination}" class="nh-portal"`));
      assert.ok(html.includes(label));
      assert.match(html, /Anne &lt;Ops&gt; &amp; &quot;Team&quot;/);
      assert.match(html, /action="\/account\/sign-out" method="post"/);
      assert.doesNotMatch(html, /portal\/login/);
      assert.match(html, /href="\/tools" aria-current="page"/);
    }
  }
});
