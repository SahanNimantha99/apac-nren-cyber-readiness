// Fast production build for demos, served on http://localhost:3001.
// Uses its own build folder (.next-demo), so it can run next to `npm run dev`.
//
//   npm run demo                                   build, then start
//   npm run demo -- --skip                         start the last build without rebuilding
//   npm run demo -- --skip --url https://x.trycloudflare.com
//                                                  links in emails point to the public tunnel address
//
// Optional .env.demo (git-ignored) overrides .env for the demo only, e.g. real
// email through Gmail instead of the local Mailpit inbox. See README.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const env = { ...process.env, NEXT_DIST_DIR: ".next-demo", NEXT_TELEMETRY_DISABLED: "1" };

if (existsSync(".env.demo")) {
  for (const line of readFileSync(".env.demo", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const local = !env.SMTP_HOST || /^(localhost|127\.0\.0\.1)$/.test(env.SMTP_HOST);
console.log(`Email: ${local ? "local Mailpit inbox only, http://localhost:8025" : `real email via ${env.SMTP_HOST}`}`);

const urlArg = args.indexOf("--url");
if (urlArg >= 0) {
  const url = args[urlArg + 1] ?? "";
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(url)) {
    console.error("--url must look like https://something.trycloudflare.com");
    process.exit(1);
  }
  env.SITE_URL = url; // read at runtime, so no rebuild is needed
}

const run = (nextArgs) => {
  const r = spawnSync("npx", ["next", ...nextArgs], { stdio: "inherit", env, shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (!args.includes("--skip")) run(["build"]);
console.log(`\nDemo running at http://localhost:3001  (email links use ${env.SITE_URL})  Ctrl+C to stop\n`);
run(["start", "-p", "3001"]);
