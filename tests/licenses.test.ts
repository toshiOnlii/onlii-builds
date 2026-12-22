import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../scripts/lib/episodes.ts";
import {
  checkLicenses,
  isAllowed,
  lockedPackages,
  parsePolicy,
} from "../scripts/lib/licenses.ts";

const allow = new Set(["MIT", "Apache-2.0", "ISC"]);

describe("SPDX expressions", () => {
  it.each([
    ["MIT", true],
    ["GPL-3.0", false],
    ["(MIT OR GPL-3.0-or-later)", true],
    ["(GPL-2.0 OR GPL-3.0)", false],
    ["MIT AND Apache-2.0", true],
    ["MIT AND GPL-3.0", false],
    ["(MIT AND ISC) OR GPL-3.0", true],
    ["Apache-2.0 WITH LLVM-exception", true],
    ["Apache-2.0+", true],
    ["SEE LICENSE IN LICENSE.md", false],
    // Malformed expressions are never allowed, even with an allowed branch.
    ["(MIT GPL-3.0", false],
    ["(MIT AGPL-3.0", false],
    ["MIT OR", false],
    ["OR MIT", false],
    ["MIT WITH", false],
    ["(MIT OR Apache-2.0", false],
    ["MIT)", false],
  ])("%s -> %s", (expr, expected) => {
    expect(isAllowed(expr, allow)).toBe(expected);
  });
});

describe("lockfile", () => {
  const lock = {
    lockfileVersion: 3,
    packages: {
      "": { name: "root" },
      "node_modules/a": { version: "1.0.0", license: "MIT" },
      "node_modules/@scope/b": { version: "2.0.0", license: "GPL-3.0" },
      "node_modules/c": { version: "1.0.0" },
      "node_modules/tool": { version: "1.0.0", license: "MPL-2.0", dev: true },
      "node_modules/runtime-mpl": { version: "1.0.0", license: "MPL-2.0" },
      "node_modules/ours": { resolved: "packages/ours", link: true },
      "packages/ours": { name: "ours", version: "0.0.0" },
      "node_modules/a/node_modules/d": {
        name: "d",
        version: "3.0.0",
        license: "ISC",
      },
    },
  };
  const policy = parsePolicy({
    allow: ["MIT", "ISC"],
    devOnlyAllow: ["MPL-2.0"],
    exceptions: { c: "license file only, MIT checked by hand" },
  });

  it("lists installed third-party packages only", () => {
    expect(lockedPackages(lock).map((p) => p.name)).toEqual([
      "@scope/b",
      "a",
      "c",
      "d",
      "runtime-mpl",
      "tool",
    ]);
    expect(() => lockedPackages({})).toThrow(/packages/);
  });

  it("reports disallowed and missing licenses, honoring dev-only allowances and exceptions", () => {
    const problems = checkLicenses(lockedPackages(lock), policy).map(
      (p) => `${p.pkg.name}: ${p.reason}`,
    );
    expect(problems).toEqual([
      "@scope/b: 許可していないライセンスです: GPL-3.0",
      "runtime-mpl: 許可していないライセンスです: MPL-2.0",
    ]);
    const noException = { ...policy, exceptions: {} };
    expect(
      checkLicenses(lockedPackages(lock), noException).map((p) => p.reason),
    ).toContain("ライセンスの記載がありません");
  });

  it("validates the policy file", () => {
    expect(() => parsePolicy({ allow: "MIT" })).toThrow(/allow/);
    expect(() => parsePolicy({ allow: [], devOnlyAllow: [1] })).toThrow(
      /devOnlyAllow/,
    );
    expect(() => parsePolicy({ allow: [], exceptions: { x: "" } })).toThrow(
      /理由/,
    );
    expect(parsePolicy({ allow: [] }).devOnlyAllow).toEqual([]);
  });

  it("passes for this repository's own lockfile", () => {
    const real = parsePolicy(
      JSON.parse(readFileSync(join(REPO_ROOT, "config/licenses.json"), "utf8")),
    );
    const packages = lockedPackages(
      JSON.parse(readFileSync(join(REPO_ROOT, "package-lock.json"), "utf8")),
    );
    expect(checkLicenses(packages, real)).toEqual([]);
  });
});
