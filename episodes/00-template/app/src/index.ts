import { EPISODE } from "../lib/episode.ts";

// Application code for this episode lives under src/. Replace this placeholder.
export function health(): { status: "ok"; episode: string } {
  return { status: "ok", episode: EPISODE };
}
