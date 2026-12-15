import { describe, expect, it } from "vitest";
import { hardenDockerfile } from "../src/index.js";

describe("docklint v0.6.0 hardenDockerfile", () => {
  it("adds --no-install-recommends, apt cleanup, and non-root USER 10001", () => {
    const raw = `FROM node:22-slim\nRUN apt-get update && apt-get install -y curl\nCMD ["node", "server.js"]\n`;
    const res = hardenDockerfile(raw);
    expect(res.changes.length).toBeGreaterThanOrEqual(3);
    expect(res.hardened).toContain("--no-install-recommends");
    expect(res.hardened).toContain("rm -rf /var/lib/apt/lists/*");
    expect(res.hardened).toContain("USER 10001\nCMD");
  });
});
