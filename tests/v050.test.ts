import { describe, expect, it } from "vitest";
import { lintDockerfile } from "../src/auditor.js";

describe("docklint v0.5.0 rules", () => {
  it("flags DL017-EXPOSE-SSH-PORT and DL018-INSECURE-TLS-DOWNLOAD", () => {
    const df = "FROM node:20-alpine\nRUN curl -k https://example.com/a.tar.gz -o a.tar.gz\nEXPOSE 22\nUSER node\n";
    const f = lintDockerfile(df, "Dockerfile");
    expect(f.some((x) => x.rule === "DL017-EXPOSE-SSH-PORT")).toBe(true);
    expect(f.some((x) => x.rule === "DL018-INSECURE-TLS-DOWNLOAD")).toBe(true);
  });
});
