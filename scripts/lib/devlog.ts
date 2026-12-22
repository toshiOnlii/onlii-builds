// Development log written by the Claude Code Stop hook (scripts/devlog-hook.ts).
//
// The hook measures what a command can measure (time, tokens) and rewrites the
// "実測値" section every time. The narrative sections (what was done, decisions,
// blockers) can only be written by Claude, so the hook asks for them once.

import { EPISODE_DIR, EPISODES_DIR, TEMPLATE } from "./episodes.ts";

export const FILL = "<!-- fill -->";
const METRICS = /<!-- metrics:start -->[\s\S]*?<!-- metrics:end -->/;

/** Gaps longer than this between transcript entries count as idle, not work. */
export const IDLE_GAP_MS = 10 * 60 * 1000;

export interface TokenTotals {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

export interface SessionSummary {
  start: Date | null;
  end: Date | null;
  elapsedMs: number;
  activeMs: number;
  tokens: TokenTotals;
  /** Model replies counted (one per API message id). */
  replies: number;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/**
 * Summarize a Claude Code transcript (JSON Lines). Each API reply can appear on
 * several lines with the same message id and usage, so usage is taken once per id.
 */
export function summarizeTranscript(jsonl: string): SessionSummary {
  const times: number[] = [];
  const usageById = new Map<string, Record<string, unknown>>();
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      continue; // a partially written last line
    }
    if (!isRecord(entry)) continue;
    if (typeof entry.timestamp === "string") {
      const t = Date.parse(entry.timestamp);
      if (!Number.isNaN(t)) times.push(t);
    }
    const message = entry.message;
    if (entry.type === "assistant" && isRecord(message) && isRecord(message.usage)) {
      const id = typeof message.id === "string" ? message.id : `line-${usageById.size}`;
      usageById.set(id, message.usage);
    }
  }
  times.sort((a, b) => a - b);
  let activeMs = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i]! - times[i - 1]!;
    if (gap <= IDLE_GAP_MS) activeMs += gap;
  }
  const tokens: TokenTotals = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
  for (const u of usageById.values()) {
    tokens.input += num(u.input_tokens);
    tokens.output += num(u.output_tokens);
    tokens.cacheWrite += num(u.cache_creation_input_tokens);
    tokens.cacheRead += num(u.cache_read_input_tokens);
  }
  const start = times.length ? new Date(times[0]!) : null;
  const end = times.length ? new Date(times[times.length - 1]!) : null;
  return {
    start,
    end,
    elapsedMs: start && end ? end.getTime() - start.getTime() : 0,
    activeMs,
    tokens,
    replies: usageById.size,
  };
}

/** Tools whose input names a file the session changed. */
const EDIT_TOOLS = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit"]);

/**
 * Files this session changed with its edit tools, relative to `root`, from the transcript.
 * Git status is not used: uncommitted files from earlier sessions (including devlogs) or
 * commits pulled during the session would mark episodes this session never touched.
 * Edits made through shell commands are not seen.
 */
export function editedPaths(jsonl: string, root: string): string[] {
  const base = toSlash(root).replace(/\/+$/, "").toLowerCase() + "/";
  const found = new Set<string>();
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.includes('"tool_use"')) continue;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const content = isRecord(entry) && isRecord(entry.message) ? entry.message.content : null;
    if (!Array.isArray(content)) continue;
    for (const item of content) {
      if (!isRecord(item) || item.type !== "tool_use" || !EDIT_TOOLS.has(String(item.name))) continue;
      const input = isRecord(item.input) ? item.input : {};
      const file = typeof input.file_path === "string" ? input.file_path : input.notebook_path;
      if (typeof file !== "string") continue;
      const abs = toSlash(file);
      if (abs.toLowerCase().startsWith(base)) found.add(abs.slice(base.length));
    }
  }
  return [...found].sort();
}

/** Forward slashes, and Git Bash's /c/... as c:/... */
function toSlash(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/([a-zA-Z])\//, "$1:/");
}

/** Episode directory names (not the template) that the given repo paths belong to. */
export function touchedEpisodes(paths: readonly string[]): string[] {
  const found = new Set<string>();
  for (const p of paths) {
    const [top, name, sub] = p.replace(/\\/g, "/").split("/");
    // Writing a devlog is the hook's own doing, not work on the episode.
    if (sub === "devlog") continue;
    if (top === EPISODES_DIR && name && name !== TEMPLATE && EPISODE_DIR.test(name)) found.add(name);
  }
  return [...found].sort();
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60000);
  return `${Math.floor(minutes / 60)}時間${pad(minutes % 60)}分`;
}

/** "YYYY-MM-DD HH:mm" in the given time zone. */
export function formatTime(d: Date, timeZone = "Asia/Tokyo"): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function logFileName(sessionId: string, start: Date | null, timeZone = "Asia/Tokyo"): string {
  const date = formatTime(start ?? new Date(), timeZone).slice(0, 10);
  const id = sessionId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "unknown";
  return `${date}-${id}.md`;
}

const fmt = (n: number) => n.toLocaleString("en-US");

export function renderMetrics(s: SessionSummary, timeZone = "Asia/Tokyo"): string {
  const total = s.tokens.input + s.tokens.output + s.tokens.cacheWrite + s.tokens.cacheRead;
  const lines = [
    "<!-- metrics:start -->",
    "<!-- Stop フックが毎回書き直す。手で編集しない。 -->",
    "",
    `- 期間: ${s.start ? formatTime(s.start, timeZone) : "-"} 〜 ${s.end ? formatTime(s.end, timeZone) : "-"}（日本時間）`,
    `- 経過時間: ${formatDuration(s.elapsedMs)}`,
    `- 作業時間: ${formatDuration(s.activeMs)}（${IDLE_GAP_MS / 60000}分を超える間隔は除外）`,
    `- 応答数: ${fmt(s.replies)}`,
    `- トークン数: 合計 ${fmt(total)}（入力 ${fmt(s.tokens.input)} / 出力 ${fmt(s.tokens.output)} / キャッシュ書き込み ${fmt(s.tokens.cacheWrite)} / キャッシュ読み込み ${fmt(s.tokens.cacheRead)}）`,
    "- 対象: メインのセッションのみ（サブエージェントの分は含まない）",
    "<!-- metrics:end -->",
  ];
  return lines.join("\n");
}

export function newLog(template: string, sessionId: string, start: Date | null, timeZone = "Asia/Tokyo"): string {
  return template
    .replaceAll("__DATE__", formatTime(start ?? new Date(), timeZone).slice(0, 10))
    .replaceAll("__SESSION__", sessionId.slice(0, 8));
}

/** Replace the metrics block, or append one if the log has none. */
export function upsertMetrics(log: string, metrics: string): string {
  if (METRICS.test(log)) return log.replace(METRICS, () => metrics);
  return `${log.replace(/\s*$/, "")}\n\n## 実測値\n\n${metrics}\n`;
}

export function needsNarrative(log: string): boolean {
  return log.includes(FILL);
}

/**
 * The Stop hook's answer. Blocks once (never while a previous Stop hook block is
 * being handled), so a session can always end.
 */
export function stopDecision(
  logs: readonly { path: string; content: string }[],
  stopHookActive: boolean,
): { decision: "block"; reason: string } | null {
  if (stopHookActive) return null;
  const pending = logs.filter((l) => needsNarrative(l.content)).map((l) => l.path);
  if (pending.length === 0) return null;
  return {
    decision: "block",
    reason: [
      `開発ログ ${pending.join("、")} の「やったこと」「判断と理由」「詰まった点」を書いてください。`,
      `各節の ${FILL} を、このセッションの内容で置き換えます（なければ「なし」）。`,
      "公開リポジトリなので、ローカルのパス・ユーザー名・顧客名・社内 Issue の内容・アカウント ID は書かないでください。",
      "「実測値」の節はフックが書くので触らないでください。",
    ].join(""),
  };
}
