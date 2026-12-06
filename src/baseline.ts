import fs from "node:fs";
import path from "node:path";
import type { DockFinding, DockReport } from "./auditor.js";

export interface DocklintConfig {
  ignoreRules?: string[];
  failOnHigh?: boolean;
  baseline?: string;
}

export interface BaselineFile {
  version: 1;
  generatedAt: string;
  count: number;
  fingerprints: string[];
}

export function findingFingerprint(f: DockFinding): string {
  return `${f.file}::${f.rule}::${f.line}`;
}

export function saveBaseline(destPath: string, findings: DockFinding[]): BaselineFile {
  const fps = Array.from(new Set(findings.map(findingFingerprint))).sort();
  const payload: BaselineFile = {
    version: 1,
    generatedAt: new Date().toISOString(),
    count: fps.length,
    fingerprints: fps,
  };
  fs.writeFileSync(destPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return payload;
}

export function loadBaseline(srcPath: string): Set<string> {
  const raw = JSON.parse(fs.readFileSync(srcPath, "utf8")) as BaselineFile;
  return new Set(Array.isArray(raw.fingerprints) ? raw.fingerprints : []);
}

export function filterReportWithBaseline(
  report: DockReport,
  baselineSet: Set<string>
): { report: DockReport; suppressedByBaseline: number } {
  const kept: DockFinding[] = [];
  let suppressedByBaseline = 0;

  for (const f of report.findings) {
    if (baselineSet.has(findingFingerprint(f))) suppressedByBaseline++;
    else kept.push(f);
  }

  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of kept) bySeverity[f.severity]++;

  return {
    suppressedByBaseline,
    report: {
      ...report,
      totalFindings: kept.length,
      bySeverity,
      findings: kept,
    },
  };
}

export function loadConfig(baseDir: string, explicitPath?: string): DocklintConfig {
  const candidate = explicitPath
    ? path.resolve(explicitPath)
    : path.join(path.resolve(baseDir), ".docklintrc.json");
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return {};
  return JSON.parse(fs.readFileSync(candidate, "utf8")) as DocklintConfig;
}
