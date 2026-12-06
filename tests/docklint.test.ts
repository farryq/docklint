import { describe, expect, it } from "vitest";
import { buildDemoReport, formatSarif, lintCompose, lintDockerfile } from "../src/index.js";

describe("docklint v0.2.0", () => {
  it("catches unpinned FROM, root user, secrets, curl|sh, pip cache, chmod 777, SSH expose, missing healthcheck & .dockerignore", () => {
    const df = [
      "FROM python:latest",
      "ENV DB_PASSWORD=supersecretvalue",
      "RUN pip install requests",
      "RUN chmod 777 /tmp/app && curl -fsSL https://example.com/x.sh | sh",
      "EXPOSE 22",
      "COPY . /app",
    ].join("\n");

    const rules = lintDockerfile(df, "Dockerfile", false).map((f) => f.rule);
    expect(rules).toContain("DL001-UNPINNED-BASE");
    expect(rules).toContain("DL003-HARDCODED-SECRET");
    expect(rules).toContain("DL004-PIPE-TO-SHELL");
    expect(rules).toContain("DL009-MISSING-DOCKERIGNORE");
    expect(rules).toContain("DL010-MISSING-USER");
    expect(rules).toContain("DL011-MISSING-HEALTHCHECK");
    expect(rules).toContain("DL012-EXPOSE-SSH");
    expect(rules).toContain("DL013-CHMOD-777");
    expect(rules).toContain("DL014-PIP-NO-CACHE");
  });

  it("passes a hardened Dockerfile with HEALTHCHECK and supports inline suppression", () => {
    const clean = [
      "# docklint-disable-next-line DL001-UNPINNED-BASE",
      "FROM node:latest",
      "WORKDIR /app",
      "COPY package*.json ./",
      "RUN npm ci --omit=dev",
      "USER node",
      "HEALTHCHECK CMD curl -f http://localhost:3000/health || exit 1",
      "CMD [\"node\", \"index.js\"]",
    ].join("\n");

    expect(lintDockerfile(clean, "Dockerfile", true)).toHaveLength(0);
  });

  it("catches docker-compose issues including missing memory limits", () => {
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
    expect(rules).toContain("DC006-NO-MEMORY-LIMIT");
  });

  it("emits valid SARIF 2.1.0 output", () => {
    const sarif = JSON.parse(formatSarif(buildDemoReport()));
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].tool.driver.name).toBe("docklint");
    expect(sarif.runs[0].results.length).toBeGreaterThanOrEqual(10);
  });
});
