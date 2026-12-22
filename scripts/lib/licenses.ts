// Dependency license check. Reads the `license` field that npm records for every
// installed package in package-lock.json, so no extra tool or network is needed.

export interface LicensePolicy {
  /** SPDX identifiers that are fine for an MIT-licensed public repository. */
  allow: string[];
  /**
   * Extra licenses allowed only for development-only packages (test runner, build tools).
   * These are never shipped with an episode's app, so their terms do not reach its users.
   */
  devOnlyAllow: string[];
  /** Packages allowed despite the policy, each with a reason. Keyed by package name. */
  exceptions: Record<string, string>;
}

export interface LockedPackage {
  name: string;
  version: string;
  license: string | null;
  /** Installed only as a development dependency (npm's `dev` flag). */
  dev: boolean;
}

export interface LicenseProblem {
  pkg: LockedPackage;
  reason: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Installed third-party packages from a lockfile (v2/v3). Workspace links are ours and skipped. */
export function lockedPackages(lock: unknown): LockedPackage[] {
  if (!isRecord(lock) || !isRecord(lock.packages)) throw new Error("package-lock.json に packages がありません（lockfileVersion 2 以上が必要）");
  const result: LockedPackage[] = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path.includes("node_modules/") || !isRecord(entry) || entry.link === true) continue;
    const name = typeof entry.name === "string" ? entry.name : path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);
    const license = typeof entry.license === "string" ? entry.license : null;
    result.push({ name, version: String(entry.version ?? ""), license, dev: entry.dev === true });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

/**
 * Whether an SPDX expression is acceptable: `A OR B` needs one allowed side,
 * `A AND B` needs both. Parentheses group; `WITH` exceptions are judged by the license.
 */
export function isAllowed(expression: string, allow: ReadonlySet<string>): boolean {
  const tokens = expression.replace(/[()]/g, (m) => ` ${m} `).trim().split(/\s+/);
  let i = 0;
  const OPERATORS = new Set(["AND", "OR", "WITH", "(", ")"]);
  // Any malformed expression (missing operand, unbalanced parenthesis) is not allowed,
  // even when another branch of an OR would be.
  let malformed = false;
  const fail = () => {
    malformed = true;
    return false;
  };
  const primary = (): boolean => {
    const t = tokens[i++];
    if (t === "(") {
      const v = orExpr();
      return tokens[i++] === ")" ? v : fail();
    }
    if (t === undefined || OPERATORS.has(t)) return fail();
    const id = t.replace(/\+$/, "");
    if (tokens[i] === "WITH") {
      const exception = tokens[i + 1];
      if (exception === undefined || OPERATORS.has(exception)) return fail();
      i += 2;
    }
    return allow.has(id);
  };
  const andExpr = (): boolean => {
    let v = primary();
    while (tokens[i] === "AND") {
      i++;
      v = primary() && v;
    }
    return v;
  };
  const orExpr = (): boolean => {
    let v = andExpr();
    while (tokens[i] === "OR") {
      i++;
      v = andExpr() || v;
    }
    return v;
  };
  const result = orExpr();
  return result && !malformed && i >= tokens.length;
}

export function checkLicenses(packages: readonly LockedPackage[], policy: LicensePolicy): LicenseProblem[] {
  const allow = new Set(policy.allow);
  const devAllow = new Set([...policy.allow, ...policy.devOnlyAllow]);
  return packages.flatMap((pkg) => {
    if (policy.exceptions[pkg.name]) return [];
    if (!pkg.license) return [{ pkg, reason: "ライセンスの記載がありません" }];
    if (!isAllowed(pkg.license, pkg.dev ? devAllow : allow)) {
      return [{ pkg, reason: `許可していないライセンスです: ${pkg.license}${pkg.dev ? "（開発用）" : ""}` }];
    }
    return [];
  });
}

export function parsePolicy(value: unknown): LicensePolicy {
  if (!isRecord(value) || !Array.isArray(value.allow) || value.allow.some((v) => typeof v !== "string")) {
    throw new Error("config/licenses.json の allow は文字列のリストにしてください");
  }
  const devOnlyAllow = value.devOnlyAllow ?? [];
  if (!Array.isArray(devOnlyAllow) || devOnlyAllow.some((v) => typeof v !== "string")) {
    throw new Error("config/licenses.json の devOnlyAllow は文字列のリストにしてください");
  }
  const exceptions = isRecord(value.exceptions) ? value.exceptions : {};
  for (const [name, reason] of Object.entries(exceptions)) {
    if (typeof reason !== "string" || reason.trim() === "") throw new Error(`例外 ${name} に理由を書いてください`);
  }
  return {
    allow: value.allow as string[],
    devOnlyAllow: devOnlyAllow as string[],
    exceptions: exceptions as Record<string, string>,
  };
}
