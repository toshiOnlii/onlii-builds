// Claude Code Stop hook: keep a development log per session for every episode the
// session touched (.claude/settings.json registers it).
//
// - Measured values (time, tokens) are rewritten on every stop.
// - If the narrative sections are still empty, the hook blocks the stop once and asks
//   Claude to fill them in.
// Fails open: an error here is reported on stderr and never traps the session.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  logFileName,
  editedPaths,
  newLog,
  renderMetrics,
  stopDecision,
  summarizeTranscript,
  touchedEpisodes,
  upsertMetrics,
} from "./lib/devlog.ts";
import { EPISODES_DIR, REPO_ROOT, TEMPLATE } from "./lib/episodes.ts";

interface HookInput {
  session_id?: string;
  transcript_path?: string;
  stop_hook_active?: boolean;
}

function main(): number {
  const input = JSON.parse(readFileSync(0, "utf8") || "{}") as HookInput;
  if (!input.session_id || !input.transcript_path || !existsSync(input.transcript_path)) return 0;

  const transcript = readFileSync(input.transcript_path, "utf8");
  const summary = summarizeTranscript(transcript);
  const episodes = touchedEpisodes(editedPaths(transcript, REPO_ROOT));
  if (episodes.length === 0) return 0;

  const logs = episodes.map((episode) => {
    const dir = join(REPO_ROOT, EPISODES_DIR, episode, "devlog");
    const rel = `${EPISODES_DIR}/${episode}/devlog/${logFileName(input.session_id!, summary.start)}`;
    const file = join(REPO_ROOT, rel);
    const ownTemplate = join(dir, "_template.md");
    const template = existsSync(ownTemplate)
      ? ownTemplate
      : join(REPO_ROOT, EPISODES_DIR, TEMPLATE, "devlog", "_template.md");
    const current = existsSync(file)
      ? readFileSync(file, "utf8")
      : newLog(readFileSync(template, "utf8"), input.session_id!, summary.start);
    const content = upsertMetrics(current, renderMetrics(summary));
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, content, "utf8");
    return { path: rel, content };
  });

  const decision = stopDecision(logs, input.stop_hook_active === true);
  if (decision) process.stdout.write(JSON.stringify(decision));
  return 0;
}

try {
  process.exitCode = main();
} catch (err) {
  console.error(`devlog-hook: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 0;
}
