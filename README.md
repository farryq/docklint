# docklint

**Zero-dependency local Dockerfile & `docker-compose.yml` security and image-bloat auditor.**

## What's New in v0.2.0

- **SARIF 2.1.0 Output (`--format sarif`)**: Native GitHub Code Scanning integration.
- **`.dockerignore` Generator (`--init-dockerignore`)**: Scaffold a hardened `.dockerignore` in one command.
- **Inline Suppression (`# docklint-disable-next-line <RULE>`)** & `--ignore-rule <list>`.
- **5 New Rules**: `DL011-MISSING-HEALTHCHECK`, `DL012-EXPOSE-SSH`, `DL013-CHMOD-777`, `DL014-PIP-NO-CACHE`, `DC006-NO-MEMORY-LIMIT` (20 rules total).

## Quick Start

```bash
# Instant zero-config demo
npx @farryq/docklint --demo

# Audit current project
npx @farryq/docklint .

# Generate a hardened .dockerignore
npx @farryq/docklint . --init-dockerignore

# Generate SARIF 2.1.0 for GitHub Security tab
npx @farryq/docklint . --format sarif --out docklint.sarif
```

## License

MIT © [farryq](https://github.com/farryq)


## v0.6.0 Auto-Harden Dockerfile (`--harden`)

Automatically add `--no-install-recommends`, apt cache cleanup, and non-root `USER 10001`:

```bash
npx @farryq/docklint --harden Dockerfile --out Dockerfile.hardened
```
