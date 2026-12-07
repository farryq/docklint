import { describe, expect, it } from "vitest";
import { lintDockerfile } from "../src/index.js";

describe("docklint v0.4.0 reproducibility & ownership rules", () => {
  it("catches npm install instead of npm ci and COPY without --chown after USER", () => {
    const df = [
      "FROM node:22-alpine",
      "WORKDIR /app",
      "RUN npm install",
      "USER node",
      "COPY app.js /app/app.js",
      "HEALTHCHECK CMD true",
    ].join("\n");

    const rules = lintDockerfile(df, "Dockerfile", true).map((f) => f.rule);
    expect(rules).toContain("DL016-NPM-INSTALL-NOT-CI");
    expect(rules).toContain("DL015-COPY-MISSING-CHOWN");
  });
});
