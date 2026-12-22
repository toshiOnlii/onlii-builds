import { describe, expect, it } from "vitest";
import { GITLEAKS_IMAGE, planGitleaks } from "../scripts/lib/gitleaks.ts";

const ARGS = ["git", "--staged"];
const ROOT = "D:/work/repo";

describe("planGitleaks", () => {
  it("prefers a gitleaks binary on PATH", () => {
    expect(planGitleaks(ARGS, ROOT, { binary: true, docker: true })).toEqual({
      file: "gitleaks",
      args: ARGS,
    });
  });

  it("falls back to the pinned Docker image with the repo mounted", () => {
    const cmd = planGitleaks(ARGS, ROOT, { binary: false, docker: true });
    expect(cmd?.file).toBe("docker");
    expect(cmd?.args).toContain(`${ROOT}:/repo`);
    expect(cmd?.args).toContain("GIT_CONFIG_VALUE_0=*");
    expect(cmd?.args.slice(-3)).toEqual([GITLEAKS_IMAGE, ...ARGS]);
  });

  it("returns null when nothing can run gitleaks, so callers fail closed", () => {
    expect(
      planGitleaks(ARGS, ROOT, { binary: false, docker: false }),
    ).toBeNull();
  });

  it("pins an explicit image version", () => {
    expect(GITLEAKS_IMAGE).toMatch(/:v\d+\.\d+\.\d+$/);
  });
});
