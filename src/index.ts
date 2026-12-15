export {
  lintDockerfile,
  lintCompose,
  auditPath,
  buildReport,
  buildDemoReport,
  hardenDockerfile,
  DEFAULT_DOCKERIGNORE,
  type HardenDockerfileResult,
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
