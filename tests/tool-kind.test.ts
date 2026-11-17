import assert from "node:assert/strict";
import test from "node:test";
import { isRegistryCheckerTool } from "../src/lib/tool-kind";

test("checker identification survives absolute and legacy URLs", () => {
  for (const url of ["/registry-checker", "/registry-checker/", "https://nrenreadiness.org/registry-checker", "https://nrenreadiness.org/registry-checker?from=tools", "http://0.0.0.0:3000/registry-checker"]) {
    assert.equal(isRegistryCheckerTool({ slug: "custom-checker", url }), true, url);
  }
  assert.equal(isRegistryCheckerTool({ slug: "public-registry-checker", url: null }), true);
});

test("other tools keep their existing details", () => {
  for (const url of [null, "/self-assessment", "/registry-checker-other", "https://example.org/?next=/registry-checker", "javascript:alert(1)", "https://["]) {
    assert.equal(isRegistryCheckerTool({ slug: "other", url }), false, String(url));
  }
});
