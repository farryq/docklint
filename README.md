# docklint

**Zero-dependency local Dockerfile & `docker-compose.yml` security and image-bloat auditor.**

Catch root containers, unpinned `:latest` tags, hardcoded `ENV`/`ARG` secrets, `curl | sh` pipes, missing `.dockerignore`, `privileged: true`, mounted `docker.sock`, and exposed database ports in < 1 second — before pushing an image.

## Quick Start

```bash
# Instant zero-config demo
npx @farryq/docklint --demo

# Audit current project
npx @farryq/docklint .

# CI gate on Critical / High findings
npx @farryq/docklint . --fail-on-high --format markdown

# Generate standalone HTML audit report
npx @farryq/docklint . --format html --out docklint-report.html
```

## Rules Checked

- **Dockerfile**: `DL001-UNPINNED-BASE`, `DL002-ROOT-USER`, `DL003-HARDCODED-SECRET`, `DL004-PIPE-TO-SHELL`, `DL005-APT-RECOMMENDS`, `DL006-APT-CACHE`, `DL007-SUDO-IN-RUN`, `DL008-ADD-REMOTE-URL`, `DL009-MISSING-DOCKERIGNORE`, `DL010-MISSING-USER`
- **docker-compose**: `DC001-PRIVILEGED`, `DC002-HOST-NETWORK`, `DC003-DOCKER-SOCKET`, `DC004-LATEST-IMAGE`, `DC005-EXPOSED-DB-PORT`

## GitHub Actions

```yaml
- uses: farryq/docklint@v0.1.0
  with:
    path: .
    fail-on-high: "true"
    format: markdown
```

## License

MIT © [farryq](https://github.com/farryq)
