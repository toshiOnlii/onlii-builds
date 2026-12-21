import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  editedPaths,
  FILL,
  formatDuration,
  logFileName,
  needsNarrative,
  newLog,
  renderMetrics,
  stopDecision,
  summarizeTranscript,
  touchedEpisodes,
  upsertMetrics,
} from "../scripts/lib/devlog.ts";
import { REPO_ROOT } from "../scripts/lib/episodes.ts";

const line = (o: unknown) => JSON.stringify(o);
const assistant = (id: string, ts: string, usage: Record<string, number>) =>
  line({ type: "assistant", timestamp: ts, message: { id, usage } });

const TRANSCRIPT = [
  line({
    type: "user",
    timestamp: "2026-12-21T00:00:00.000Z",
    message: { content: "start" },
  }),
  // The same API reply is recorded on two lines; usage must count once.
  assistant("msg_1", "2026-12-21T00:01:00.000Z", {
    input_tokens: 10,
    output_tokens: 5,
    cache_creation_input_tokens: 100,
    cache_read_input_tokens: 1000,
  }),
  assistant("msg_1", "2026-12-21T00:01:30.000Z", {
    input_tokens: 10,
    output_tokens: 5,
    cache_creation_input_tokens: 100,
    cache_read_input_tokens: 1000,
  }),
  // 30 minutes idle, then more work.
  assistant("msg_2", "2026-12-21T00:31:30.000Z", {
    input_tokens: 1,
    output_tokens: 2,
  }),
  assistant("msg_3", "2026-12-21T00:36:30.000Z", {
    input_tokens: 3,
    output_tokens: 4,
  }),
  "{ partially written",
].join("\n");

describe("summarizeTranscript", () => {
  it("dedupes usage per message and separates idle time", () => {
    const s = summarizeTranscript(TRANSCRIPT);
    expect(s.tokens).toEqual({
      input: 14,
      output: 11,
      cacheWrite: 100,
      cacheRead: 1000,
    });
    expect(s.replies).toBe(3);
    expect(s.elapsedMs).toBe(36.5 * 60_000);
    expect(s.activeMs).toBe(6.5 * 60_000); // 1.5 min + 5 min; the 30-minute gap is idle
  });

  it("handles an empty transcript", () => {
    const s = summarizeTranscript("");
    expect(s).toMatchObject({
      start: null,
      end: null,
      elapsedMs: 0,
      replies: 0,
    });
  });
});

describe("paths and names", () => {
  it("takes edited files from the transcript's own edit tools", () => {
    const toolUse = (name: string, input: Record<string, string>) =>
      JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name, input }] } });
    const jsonl = [
      toolUse("Edit", { file_path: "C:\\Repo\\onlii-builds\\episodes\\01-a-b\\app\\x.ts" }),
      toolUse("Write", { file_path: "c:/repo/onlii-builds/episodes/02-c-d/specs/requirements.md" }),
      toolUse("NotebookEdit", { notebook_path: "/c/Repo/onlii-builds/episodes/03-e-f/n.ipynb" }),
      toolUse("Read", { file_path: "C:\\Repo\\onlii-builds\\episodes\\04-g-h\\x.ts" }),
      toolUse("Write", { file_path: "C:\\Repo\\other\\episodes\\05-i-j\\x.ts" }),
      toolUse("Edit", { file_path: "C:\\Repo\\onlii-builds-old\\episodes\\06-k-l\\x.ts" }),
      "not json but mentions \"tool_use\"",
    ].join("\n");
    expect(editedPaths(jsonl, "C:\\Repo\\onlii-builds")).toEqual([
      "episodes/01-a-b/app/x.ts",
      "episodes/02-c-d/specs/requirements.md",
      "episodes/03-e-f/n.ipynb",
    ]);
  });

  it("does not count the hook's own devlog files as work on an episode", () => {
    expect(touchedEpisodes(["episodes/01-foo-bar/devlog/2026-12-21-x.md"])).toEqual([]);
  });

  it("finds touched episodes, ignoring the template", () => {
    expect(
      touchedEpisodes([
        "episodes/02-crm-lite/app/src/a.ts",
        "episodes\\01-expense-tracker\\specs\\requirements.md",
        "episodes/00-template/README.md",
        "episodes/README.md",
        "scripts/x.ts",
      ]),
    ).toEqual(["01-expense-tracker", "02-crm-lite"]);
  });

  it("names a log by Japan date and session id", () => {
    // 2026-12-21 20:00 UTC is 2026-12-22 in Japan.
    expect(
      logFileName("ab12-cd34-ef56", new Date("2026-12-21T20:00:00Z")),
    ).toBe("2026-12-22-ab12cd34.md");
    expect(formatDuration(95 * 60_000)).toBe("1時間35分");
  });
});

describe("log content", () => {
  const template = readFileSync(
    join(REPO_ROOT, "episodes/00-template/devlog/_template.md"),
    "utf8",
  );
  const summary = summarizeTranscript(TRANSCRIPT);

  it("fills the real template and keeps the narrative pending", () => {
    const log = upsertMetrics(
      newLog(template, "abcdef123456", summary.start),
      renderMetrics(summary),
    );
    expect(log).toContain("# 開発ログ 2026-12-21（セッション abcdef12）");
    expect(log).toContain("トークン数: 合計 1,125");
    expect(log).toContain("作業時間: 0時間07分");
    expect(needsNarrative(log)).toBe(true);
  });

  it("rewrites the metrics block in place and leaves the narrative alone", () => {
    const first = upsertMetrics(
      newLog(template, "s", summary.start),
      renderMetrics(summary),
    );
    const written = first.replaceAll(FILL, "書いた");
    const again = upsertMetrics(
      written,
      renderMetrics(summarizeTranscript("")),
    );
    expect(again).toContain("書いた");
    expect(again).toContain("トークン数: 合計 0");
    expect(again.match(/metrics:start/g)).toHaveLength(1);
    expect(needsNarrative(again)).toBe(false);
  });

  it("appends a metrics section to a log without one", () => {
    expect(
      upsertMetrics("# log\n", "<!-- metrics:start -->x<!-- metrics:end -->"),
    ).toBe(
      "# log\n\n## 実測値\n\n<!-- metrics:start -->x<!-- metrics:end -->\n",
    );
  });
});

describe("stopDecision", () => {
  const pending = {
    path: "episodes/01-a-b/devlog/x.md",
    content: `## やったこと\n\n${FILL}\n`,
  };
  const done = {
    path: "episodes/02-c-d/devlog/y.md",
    content: "## やったこと\n\n書いた\n",
  };

  it("blocks once while narrative sections are empty", () => {
    const d = stopDecision([pending, done], false);
    expect(d?.decision).toBe("block");
    expect(d?.reason).toContain("episodes/01-a-b/devlog/x.md");
    expect(d?.reason).not.toContain("02-c-d");
  });

  it("never blocks again during a stop-hook continuation, or when logs are written", () => {
    expect(stopDecision([pending], true)).toBeNull();
    expect(stopDecision([done], false)).toBeNull();
    expect(stopDecision([], false)).toBeNull();
  });
});
