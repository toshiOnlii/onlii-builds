// Create episodes/NN-<slug>/ from episodes/00-template/.
//
// Usage:
//   npm run new-episode -- <slug>              # next number
//   npm run new-episode -- <slug> --number 07

import { createEpisode, EPISODES_DIR } from "./lib/episodes.ts";

function main(argv: string[]): number {
  const slug = argv.find((a) => !a.startsWith("--"));
  const i = argv.indexOf("--number");
  const number = i >= 0 ? argv[i + 1] : undefined;
  if (!slug || (i >= 0 && !number)) {
    console.error("使い方: npm run new-episode -- <slug> [--number NN]");
    return 1;
  }
  const created = createEpisode(slug, undefined, number);
  console.log(`${EPISODES_DIR}/${created.name}/ を作りました（${created.files.length} ファイル）`);
  console.log("次に: npm install（workspace の登録）→ specs/requirements.md を書く");
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (err) {
  console.error(`FAIL  ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
