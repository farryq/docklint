import fs from "node:fs";
import path from "node:path";

export type Severity = "critical" | "high" | "medium" | "low";

export interface DockFinding {
  file: string;
  line: number;
  rule: string;
  severity: Severity;
  message: string;
  fix: string;
}

export interface DockReport {
  scannedFiles: number;
  totalFindings: number;
  bySeverity: Record<Severity, number>;
  findings: DockFinding[];
}

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".venv", "__pycache__"]);

export function lintDockerfile(
  content: string,
  fileLabel = "Dockerfile",
  hasDockerignore = true
): DockFinding[] {
  const findings: DockFinding[] = [];
  const rawLines = content.split(/\r?\n/);

  let hasUserInstruction = false;
  let lastFromLine = 1;
  let stageCount = 0;

  // Join backslash-continued lines while preserving starting line number
  const instructions: Array<{ line: number; text: string }> = [];
  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    let combined = trimmed;
    const startLine = i + 1;
    while (combined.endsWith("\\") && i + 1 < rawLines.length) {
      combined = combined.slice(0, -1).trimEnd() + " " + rawLines[++i].trim();
    }
    instructions.push({ line: startLine, text: combined });
  }

  for (const inst of instructions) {
    const upper = inst.text.toUpperCase();

    if (upper.startsWith("FROM ")) {
      stageCount++;
      lastFromLine = inst.line;
      const imgMatch = inst.text.match(/^FROM\s+(?:--platform=\S+\s+)?(\S+)/i);
      const img = imgMatch ? imgMatch[1] : "";
      if (img && img.toLowerCase() !== "scratch") {
        if (img.endsWith(":latest") || (!img.includes(":") && !img.includes("@sha256:"))) {
          findings.push({
            file: fileLabel,
            line: inst.line,
            rule: "DL001-UNPINNED-BASE",
            severity: "high",
            message: `Unpinned base image "${img}" can silently break builds or pull vulnerable layers.`,
            fix: "Pin an explicit version tag or @sha256 digest (e.g. node:22-alpine).",
          });
        }
      }
    }

    if (upper.startsWith("USER ")) {
      const userVal = inst.text.slice(5).trim().split(":")[0].toLowerCase();
      if (userVal === "root" || userVal === "0") {
        findings.push({
          file: fileLabel,
          line: inst.line,
          rule: "DL002-ROOT-USER",
          severity: "high",
          message: "Explicitly switching to root user weakens container isolation.",
          fix: "Run the final stage as a dedicated non-root user (e.g. USER node or USER 1001).",
        });
      } else {
        hasUserInstruction = true;
      }
    }

    if (upper.startsWith("ENV ") || upper.startsWith("ARG ")) {
      if (
        /(?:SECRET|PASSWORD|PASSWD|API_KEY|PRIVATE_KEY|TOKEN|AWS_SECRET)\s*[= ]\s*[^\s$]+/i.test(
          inst.text
        ) &&
        !/=\s*["']?["']?\s*$/.test(inst.text)
      ) {
        findings.push({
          file: fileLabel,
          line: inst.line,
          rule: "DL003-HARDCODED-SECRET",
          severity: "critical",
          message: "Hardcoded secret or credential detected in ENV/ARG (persisted in image layers).",
          fix: "Pass secrets at runtime or via BuildKit --mount=type=secret instead of ENV/ARG.",
        });
      }
    }

    if (upper.startsWith("RUN ")) {
      if (/(?:curl|wget)[^|]*\|\s*(?:sh|bash|zsh)\b/i.test(inst.text)) {
        findings.push({
          file: fileLabel,
          line: inst.line,
          rule: "DL004-PIPE-TO-SHELL",
          severity: "critical",
          message: "Piping remote curl/wget output directly into a shell is a supply-chain risk.",
          fix: "Download the script/binary, verify its SHA-256 checksum, then execute.",
        });
      }
      if (/apt-get\s+install/i.test(inst.text)) {
        if (!/--no-install-recommends/i.test(inst.text)) {
          findings.push({
            file: fileLabel,
            line: inst.line,
            rule: "DL005-APT-RECOMMENDS",
            severity: "medium",
            message: "apt-get install without --no-install-recommends bloats image size.",
            fix: "Add --no-install-recommends to apt-get install.",
          });
        }
        if (!/rm\s+-rf\s+\/var\/lib\/apt\/lists/i.test(inst.text)) {
          findings.push({
            file: fileLabel,
            line: inst.line,
            rule: "DL006-APT-CACHE",
            severity: "medium",
            message: "apt package lists left in layer increase final image size.",
            fix: "Chain && rm -rf /var/lib/apt/lists/* in the same RUN layer.",
          });
        }
      }
      if (/\bsudo\b/i.test(inst.text)) {
        findings.push({
          file: fileLabel,
          line: inst.line,
          rule: "DL007-SUDO-IN-RUN",
          severity: "low",
          message: "Using sudo inside Dockerfile RUN is unnecessary and unpredictable.",
          fix: "Execute privileged setup before switching USER, or use gosu/su-exec.",
        });
      }
    }

    if (upper.startsWith("ADD ") && /^ADD\s+https?:\/\//i.test(inst.text)) {
      findings.push({
        file: fileLabel,
        line: inst.line,
        rule: "DL008-ADD-REMOTE-URL",
        severity: "medium",
        message: "ADD with remote URL lacks checksum verification and breaks layer caching.",
        fix: "Use RUN curl -fsSL + sha256sum verification instead of ADD <url>.",
      });
    }

    if (upper.startsWith("COPY ") && /^COPY\s+\.\s+/i.test(inst.text) && !hasDockerignore) {
      findings.push({
        file: fileLabel,
        line: inst.line,
        rule: "DL009-MISSING-DOCKERIGNORE",
        severity: "high",
        message: "COPY . without a .dockerignore can leak .git, .env, and node_modules into the image.",
        fix: "Add a .dockerignore file excluding .git, .env*, node_modules, and build artifacts.",
      });
    }
  }

  if (stageCount > 0 && !hasUserInstruction) {
    findings.push({
      file: fileLabel,
      line: lastFromLine,
      rule: "DL010-MISSING-USER",
      severity: "high",
      message: "No non-root USER instruction found; container will run as root by default.",
      fix: "Add a non-root USER directive before CMD/ENTRYPOINT.",
    });
  }

  return findings;
}

export function lintCompose(content: string, fileLabel = "docker-compose.yml"): DockFinding[] {
  const findings: DockFinding[] = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    if (/^privileged\s*:\s*true\b/i.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "DC001-PRIVILEGED",
        severity: "critical",
        message: "privileged: true grants full host kernel capabilities to the container.",
        fix: "Remove privileged: true and grant only minimal cap_add capabilities if needed.",
      });
    }
    if (/^network_mode\s*:\s*["']?host["']?\b/i.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "DC002-HOST-NETWORK",
        severity: "high",
        message: "network_mode: host bypasses Docker network isolation.",
        fix: "Use a dedicated bridge network and publish only required ports.",
      });
    }
    if (/\/var\/run\/docker\.sock\b/.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "DC003-DOCKER-SOCKET",
        severity: "critical",
        message: "Mounting /var/run/docker.sock gives root-equivalent control over the host.",
        fix: "Avoid mounting docker.sock or restrict via a read-only socket proxy.",
      });
    }
    if (/^image\s*:\s*\S+:latest\b/i.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "DC004-LATEST-IMAGE",
        severity: "medium",
        message: "Service uses :latest image tag, risking unpinned drift across deploys.",
        fix: "Pin an explicit immutable version tag.",
      });
    }
    if (/^\-\s*["']?(?:0\.0\.0\.0:)?(?:5432|3306|6379|27017):/.test(trimmed)) {
      findings.push({
        file: fileLabel,
        line: lineNo,
        rule: "DC005-EXPOSED-DB-PORT",
        severity: "high",
        message: "Database/cache port bound to all interfaces (0.0.0.0).",
        fix: "Bind to 127.0.0.1:<port>:<port> for local dev or remove host port mapping.",
      });
    }
  });

  return findings;
}

function isDockerfile(name: string): boolean {
  const lower = name.toLowerCase();
  return lower === "dockerfile" || lower.startsWith("dockerfile.") || lower.endsWith(".dockerfile");
}

function isComposeFile(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    /^(?:docker-)?compose(?:\.[a-z0-9_-]+)?\.ya?ml$/.test(lower)
  );
}

export function buildReport(findings: DockFinding[], scannedFiles: number): DockReport {
  const bySeverity: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  for (const f of findings) bySeverity[f.severity]++;
  return {
    scannedFiles,
    totalFindings: findings.length,
    bySeverity,
    findings,
  };
}

export function auditPath(targetPath: string): DockReport {
  const abs = path.resolve(targetPath);
  const stat = fs.statSync(abs);
  const files: string[] = [];

  if (stat.isFile()) {
    files.push(abs);
  } else {
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && (isDockerfile(entry.name) || isComposeFile(entry.name))) {
          files.push(full);
        }
      }
    };
    walk(abs);
  }

  const baseDir = stat.isDirectory() ? abs : path.dirname(abs);
  const findings: DockFinding[] = [];

  for (const fp of files.sort()) {
    const name = path.basename(fp);
    const rel = path.relative(baseDir, fp) || name;
    const text = fs.readFileSync(fp, "utf8");
    if (isComposeFile(name)) {
      findings.push(...lintCompose(text, rel));
    } else {
      const hasDockerignore = fs.existsSync(path.join(path.dirname(fp), ".dockerignore"));
      findings.push(...lintDockerfile(text, rel, hasDockerignore));
    }
  }

  return buildReport(findings, files.length);
}

export function buildDemoReport(): DockReport {
  const demoDockerfile = [
    "FROM node:latest",
    "WORKDIR /app",
    "ENV API_KEY=sk-demoABCDEFGHIJKLMNOPQRSTUV",
    "RUN apt-get update && apt-get install -y curl",
    "RUN curl -fsSL https://example.com/install.sh | bash",
    "COPY . .",
    "CMD [\"node\", \"server.js\"]",
  ].join("\n");

  const demoCompose = [
    "services:",
    "  app:",
    "    image: myapp:latest",
    "    privileged: true",
    "    volumes:",
    "      - /var/run/docker.sock:/var/run/docker.sock",
    "  db:",
    "    image: postgres:16",
    "    ports:",
    "      - \"5432:5432\"",
  ].join("\n");

  const findings = [
    ...lintDockerfile(demoDockerfile, "Dockerfile", false),
    ...lintCompose(demoCompose, "docker-compose.yml"),
  ];
  return buildReport(findings, 2);
}
