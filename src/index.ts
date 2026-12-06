export {
  lintDockerfile,
  lintCompose,
  auditPath,
  buildReport,
  buildDemoReport,
  DEFAULT_DOCKERIGNORE,
  type Severity,
  type DockFinding,
  type DockReport,
  type DockLintOptions,
} from "./auditor.js";

export { formatTable, formatMarkdown, formatHtml, formatSarif } from "./reporter.js";
export {
  findingFingerprint,
  saveBaseline,
  loadBaseline,
  filterReportWithBaseline,
  loadConfig,
  type DocklintConfig,
  type BaselineFile,
} from "./baseline.js";
