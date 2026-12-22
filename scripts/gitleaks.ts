// Run gitleaks with the given arguments, via PATH or Docker. Fails closed.
//
// Used by .githooks/pre-commit (`git --staged`) and `npm run secrets:scan` (full history).
// Exit code: gitleaks' own (1 = leaks found), or 2 when gitleaks cannot run at all.

import { spawnSync } from "node:child_process";
import { planGitleaks } from "./lib/gitleaks.ts";

function succeeds(file: string, args: string[]): boolean {
  const r = spawnSync(file, args, { stdio: "ignore" });
  return !r.error && r.status === 0;
}

function repoRoot(): string {
  const r = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
  });
  if (r.error || r.status !== 0)
    throw new Error("git リポジトリの中で実行してください");
  return r.stdout.trim();
}

function main(argv: string[]): number {
  const root = repoRoot();
  const args = [...argv, "--config", ".gitleaks.toml"];
  const binary = succeeds("gitleaks", ["version"]);
  // `docker info` fails when Docker Desktop is installed but not running.
  const docker = !binary && succeeds("docker", ["info"]);

  const command = planGitleaks(args, root, { binary, docker });
  if (!command) {
    console.error(
      [
        "gitleaks を実行できないため、処理を止めました。次のどちらかを用意してください:",
        "  - gitleaks を PATH に入れる（例: winget install Gitleaks.Gitleaks）",
        "  - Docker Desktop を起動する",
      ].join("\n"),
    );
    return 2;
  }

  const r = spawnSync(command.file, command.args, {
    cwd: root,
    stdio: "inherit",
  });
  if (r.error) {
    console.error(`gitleaks の起動に失敗しました: ${r.error.message}`);
    return 2;
  }
  return r.status ?? 2;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 2;
}
