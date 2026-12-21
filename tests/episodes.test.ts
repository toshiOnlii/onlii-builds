import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createEpisode,
  listEpisodes,
  nextNumber,
  REPO_ROOT,
  rewrite,
  templateFiles,
  validateSlug,
} from "../scripts/lib/episodes.ts";

/** A repo with a minimal template: README, an app file, devlog entries and build output. */
function fakeRepo(): string {
  const root = mkdtempSync(join(tmpdir(), "onlii-builds-"));
  const t = join(root, "episodes", "00-template");
  for (const d of [
    "app/lib",
    "app/node_modules/x",
    "app/cdk.out",
    "devlog",
    "specs",
  ]) {
    mkdirSync(join(t, d), { recursive: true });
  }
  writeFileSync(
    join(t, "README.md"),
    "# 00-template\n\n<!-- template-only:start -->\n雛形です\n<!-- template-only:end -->\n本文\n",
  );
  writeFileSync(
    join(t, "app/package.json"),
    '{"name":"@onlii-builds/ep-00-template"}',
  );
  writeFileSync(
    join(t, "app/lib/episode.ts"),
    'export const EPISODE = "00-template";\n',
  );
  writeFileSync(join(t, "app/node_modules/x/index.js"), "");
  writeFileSync(join(t, "app/cdk.out/manifest.json"), "{}");
  writeFileSync(join(t, "app/logo.png"), Buffer.from([0x89, 0x50]));
  writeFileSync(join(t, "devlog/README.md"), "log");
  writeFileSync(join(t, "devlog/_template.md"), "# __DATE__");
  writeFileSync(
    join(t, "devlog/2026-01-01-abcdefgh.md"),
    "template's own session log",
  );
  writeFileSync(join(t, "specs/requirements.md"), "# 要件: 00-template\n");
  return root;
}

describe("slug and numbering", () => {
  it.each([
    ["expense-tracker", null],
    ["ab", "3〜40文字"],
    ["Expense", "英小文字"],
    ["-lead", "英小文字"],
    ["a--b", "続けて"],
    ["template", "template"],
  ])("validates %s", (slug, expected) => {
    const problem = validateSlug(slug);
    if (expected === null) expect(problem).toBeNull();
    else expect(problem).toContain(expected);
  });

  it("numbers after the highest existing episode", () => {
    expect(nextNumber([])).toBe("01");
    expect(nextNumber(["01-a-b-c", "07-x-y-z"])).toBe("08");
    expect(() => nextNumber(["99-last-one"])).toThrow(/99/);
  });
});

describe("rewrite", () => {
  it("renames the episode and drops template-only notes", () => {
    const out = rewrite(
      "# 00-template\n<!-- template-only:start -->\nx\n<!-- template-only:end -->\nok ep-00-template",
      "03-crm-lite",
    );
    expect(out).toBe("# 03-crm-lite\nok ep-03-crm-lite");
  });
});

describe("createEpisode", () => {
  it("copies the template, skipping build output and template session logs", () => {
    const root = fakeRepo();
    expect(templateFiles(join(root, "episodes/00-template"))).toEqual([
      "README.md",
      "app/lib/episode.ts",
      "app/logo.png",
      "app/package.json",
      "devlog/README.md",
      "devlog/_template.md",
      "specs/requirements.md",
    ]);
    const created = createEpisode("expense-tracker", root);
    expect(created.name).toBe("01-expense-tracker");
    const dir = join(root, "episodes/01-expense-tracker");
    expect(readFileSync(join(dir, "app/package.json"), "utf8")).toContain(
      "ep-01-expense-tracker",
    );
    expect(readFileSync(join(dir, "app/lib/episode.ts"), "utf8")).toContain(
      '"01-expense-tracker"',
    );
    expect(readFileSync(join(dir, "README.md"), "utf8")).toBe(
      "# 01-expense-tracker\n\n本文\n",
    );
    expect(readFileSync(join(dir, "app/logo.png"))).toEqual(
      Buffer.from([0x89, 0x50]),
    );
    expect(existsSync(join(dir, "app/node_modules"))).toBe(false);
    expect(existsSync(join(dir, "devlog/2026-01-01-abcdefgh.md"))).toBe(false);
    expect(listEpisodes(root)).toEqual(["01-expense-tracker"]);
  });

  it("refuses duplicates and bad numbers", () => {
    const root = fakeRepo();
    createEpisode("expense-tracker", root);
    expect(() => createEpisode("expense-tracker", root)).toThrow(
      /すでにあります/,
    );
    expect(() => createEpisode("crm-lite", root, "01")).toThrow(/01 話/);
    expect(() => createEpisode("crm-lite", root, "00")).toThrow(/01〜99/);
    expect(() => createEpisode("crm-lite", root, "7")).toThrow(/2桁/);
    expect(createEpisode("crm-lite", root, "05").name).toBe("05-crm-lite");
    expect(createEpisode("invoice-flow", root).name).toBe("06-invoice-flow");
  });

  it("works on the real template", () => {
    const files = templateFiles(join(REPO_ROOT, "episodes/00-template"));
    expect(files).toContain("specs/requirements.md");
    expect(files).toContain("app/cdk.json");
    expect(files.some((f) => f.includes("node_modules"))).toBe(false);
  });
});
