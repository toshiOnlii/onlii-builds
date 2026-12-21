// Fail when an installed dependency's license is not on the allowlist in
// config/licenses.json. Reads package-lock.json; run `npm install` first.
//
// Usage: npm run licenses

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO_ROOT } from "./lib/episodes.ts";
import { checkLicenses, lockedPackages, parsePolicy } from "./lib/licenses.ts";

function main(): number {
  const policy = parsePolicy(JSON.parse(readFileSync(join(REPO_ROOT, "config", "licenses.json"), "utf8")));
  const packages = lockedPackages(JSON.parse(readFileSync(join(REPO_ROOT, "package-lock.json"), "utf8")));
  const problems = checkLicenses(packages, policy);
  for (const p of problems) console.error(`FAIL  ${p.pkg.name}@${p.pkg.version}: ${p.reason}`);

  const counts = new Map<string, number>();
  for (const p of packages) counts.set(p.license ?? "(なし)", (counts.get(p.license ?? "(なし)") ?? 0) + 1);
  const summary = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l} ${n}`);
  console.log(`\n${packages.length} パッケージ: ${summary.join("、")}`);
  console.log(`不合格 ${problems.length} 件`);
  return problems.length > 0 ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (err) {
  console.error(`FAIL  ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
