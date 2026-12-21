// Decide how to run gitleaks on this machine: a gitleaks binary on PATH first,
// then the official Docker image. Neither available means the caller must fail closed.

/** Pinned so a hook run is reproducible. Bump deliberately. */
export const GITLEAKS_IMAGE = "ghcr.io/gitleaks/gitleaks:v8.30.1";

export interface Command {
  file: string;
  args: string[];
}

export interface Availability {
  binary: boolean;
  docker: boolean;
}

/**
 * Build the command that runs `gitleaks <args>` against the repository at `repoRoot`.
 * Returns null when no runner is available.
 */
export function planGitleaks(
  args: readonly string[],
  repoRoot: string,
  available: Availability,
): Command | null {
  if (available.binary) return { file: "gitleaks", args: [...args] };
  if (!available.docker) return null;
  return {
    file: "docker",
    args: [
      "run",
      "--rm",
      "-v",
      `${repoRoot}:/repo`,
      "-w",
      "/repo",
      // The bind mount's owner differs from the container user; without this,
      // git inside the container refuses the repository as "dubious ownership".
      "-e",
      "GIT_CONFIG_COUNT=1",
      "-e",
      "GIT_CONFIG_KEY_0=safe.directory",
      "-e",
      "GIT_CONFIG_VALUE_0=*",
      GITLEAKS_IMAGE,
      ...args,
    ],
  };
}
