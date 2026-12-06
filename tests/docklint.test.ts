import { describe, expect, it } from "vitest";
import { buildDemoReport, lintCompose, lintDockerfile } from "../src/index.js";

describe("docklint", () => {
  it("catches unpinned FROM, root user, secrets, curl|sh, apt bloat, and missing .dockerignore", () => {
    const df = [
      "FROM python:latest",
      "ENV DB_PASSWORD=supersecretvalue",
      "RUN apt-get update && apt-get install -y gcc",
      "RUN curl -fsSL https://example.com/x.sh | sh",
      "COPY . /app",
    ].join("\n");

    const findings = lintDockerfile(df, "Dockerfile", false);
    const rules = findings.map((f) => f.rule);

    expect(rules).toContain("DL001-UNPINNED-BASE");
    expect(rules).toContain("DL003-HARDCODED-SECRET");
    expect(rules).toContain("DL004-PIPE-TO-SHELL");
    expect(rules).toContain("DL005-APT-RECOMMENDS");
    expect(rules).toContain("DL006-APT-CACHE");
    expect(rules).toContain("DL009-MISSING-DOCKERIGNORE");
    expect(rules).toContain("DL010-MISSING-USER");
  });

  it("passes a hardened multi-stage Dockerfile with zero findings", () => {
    const clean = [
      "FROM node:22-alpine",
      "WORKDIR /app",
      "COPY package*.json ./",
      "RUN npm ci --omit=dev",
      "USER node",
      "CMD [\"node\", \"index.js\"]",
    ].join("\n");

    expect(lintDockerfile(clean, "Dockerfile", true)).toHaveLength(0);
  });

  it("catches privileged, docker.sock, host network, and exposed DB ports in docker-compose", () => {
    const compose = [
      "services:",
      "  web:",
      "    image: app:latest",
      "    privileged: true",
      "    network_mode: host",
      "    volumes:",
      "      - /var/run/docker.sock:/var/run/docker.sock",
      "    ports:",
      "      - \"6379:6379\"",
    ].join("\n");

    const rules = lintCompose(compose).map((f) => f.rule);
    expect(rules).toContain("DC001-PRIVILEGED");
    expect(rules).toContain("DC002-HOST-NETWORK");
    expect(rules).toContain("DC003-DOCKER-SOCKET");
    expect(rules).toContain("DC004-LATEST-IMAGE");
    expect(rules).toContain("DC005-EXPOSED-DB-PORT");
  });

  it("builds demo report cleanly", () => {
    const report = buildDemoReport();
    expect(report.scannedFiles).toBe(2);
    expect(report.totalFindings).toBeGreaterThanOrEqual(8);
  });
});
