// Episodes: episodes/NN-<slug>/, copied from episodes/00-template/.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const REPO_ROOT = resolve(import.meta.dirname, "..", "..");
export const EPISODES_DIR = "episodes";
export const TEMPLATE = "00-template";

export const EPISODE_DIR = /^(\d{2})-([a-z0-9][a-z0-9-]*)$/;
export const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Never copied: build output, installed packages, and the template's own devlog entries. */
const SKIP = new Set(["node_modules", "cdk.out", "cdk.context.json", "coverage", "dist"]);
const TEXT = /\.(md|ts|json|ya?ml|txt)$/i;

export function validateSlug(slug: string): string | null {
  if (!SLUG.test(slug)) return "slug は英小文字・数字・ハイフンの3〜40文字にしてください（先頭と末尾はハイフン以外）";
  if (slug.includes("--")) return "slug にハイフンを続けて書けません";
  if (slug === "template") return "slug に template は使えません";
  return null;
}

/** Existing episode directory names, template excluded. */
export function listEpisodes(root = REPO_ROOT): string[] {
  const dir = join(root, EPISODES_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name !== TEMPLATE && EPISODE_DIR.test(name))
    .sort();
}

export function nextNumber(existing: readonly string[]): string {
  const max = existing.reduce((m, name) => Math.max(m, Number(EPISODE_DIR.exec(name)?.[1] ?? 0)), 0);
  if (max >= 99) throw new Error("話数が 99 を超えます");
  return String(max + 1).padStart(2, "0");
}

/**
 * Prepare a copied text file: replace the template's identifier and drop notes that
 * only make sense in the template (between template-only markers).
 */
export function rewrite(text: string, episode: string): string {
  return text
    .replace(/<!-- template-only:start -->[\s\S]*?<!-- template-only:end -->\r?\n?/g, "")
    .replaceAll(TEMPLATE, episode);
}

/** Template files to copy, as paths relative to the template directory. */
export function templateFiles(templateDir: string): string[] {
  const walk = (rel: string): string[] =>
    readdirSync(join(templateDir, rel))
      .sort()
      .flatMap((name) => {
        if (SKIP.has(name)) return [];
        const child = rel ? `${rel}/${name}` : name;
        if (statSync(join(templateDir, child)).isDirectory()) return walk(child);
        // Only the template and README of devlog/ belong in a new episode.
        if (child.startsWith("devlog/") && !["devlog/README.md", "devlog/_template.md"].includes(child)) return [];
        return [child];
      });
  return walk("");
}

export interface CreatedEpisode {
  name: string;
  dir: string;
  files: string[];
}

/** Copy the template into episodes/NN-<slug>/. Refuses to overwrite anything. */
export function createEpisode(slug: string, root = REPO_ROOT, number?: string): CreatedEpisode {
  const problem = validateSlug(slug);
  if (problem) throw new Error(problem);
  const existing = listEpisodes(root);
  if (existing.some((name) => EPISODE_DIR.exec(name)?.[2] === slug)) {
    throw new Error(`slug ${slug} の話はすでにあります`);
  }
  const nn = number ?? nextNumber(existing);
  if (!/^\d{2}$/.test(nn) || nn === "00") throw new Error("話数は 01〜99 の2桁で指定してください");
  if (existing.some((name) => name.startsWith(`${nn}-`))) throw new Error(`${nn} 話はすでにあります`);

  const name = `${nn}-${slug}`;
  const templateDir = join(root, EPISODES_DIR, TEMPLATE);
  const dir = join(root, EPISODES_DIR, name);
  if (existsSync(dir)) throw new Error(`${EPISODES_DIR}/${name} はすでにあります`);

  const files = templateFiles(templateDir);
  for (const rel of files) {
    const from = join(templateDir, rel);
    const to = join(dir, rel);
    mkdirSync(join(to, ".."), { recursive: true });
    if (TEXT.test(rel)) writeFileSync(to, rewrite(readFileSync(from, "utf8"), name), "utf8");
    else copyFileSync(from, to);
  }
  return { name, dir, files };
}
