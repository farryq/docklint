import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildDemoReport,
  filterReportWithBaseline,
  formatSarif,
  lintCompose,
  lintDockerfile,
  loadBaseline,
  loadConfig,
  saveBaseline,
} from "../src/index.js";

describe("docklint v0.3.0", () => {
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

  it("supports baseline diffing and .docklintrc.json config", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "docklint-v3-"));
    fs.writeFileSync(
      path.join(tmp, ".docklintrc.json"),
      JSON.stringify({ ignoreRules: ["DL011-MISSING-HEALTHCHECK"] }),
      "utf8"
    );
    expect(loadConfig(tmp).ignoreRules).toEqual(["DL011-MISSING-HEALTHCHECK"]);

    const demo = buildDemoReport();
    const bl = path.join(tmp, "baseline.json");
    saveBaseline(bl, demo.findings);
    const diff = filterReportWithBaseline(demo, loadBaseline(bl));
    expect(diff.suppressedByBaseline).toBe(demo.totalFindings);
    expect(diff.report.totalFindings).toBe(0);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("catches docker-compose issues and emits valid SARIF 2.1.0", () => {
    const rules = lintCompose("services:\n  web:\n    privileged: true\n").map((f) => f.rule);
    expect(rules).toContain("DC001-PRIVILEGED");
    expect(rules).toContain("DC006-NO-MEMORY-LIMIT");

    const sarif = JSON.parse(formatSarif(buildDemoReport()));
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].tool.driver.name).toBe("docklint");
  });
});
