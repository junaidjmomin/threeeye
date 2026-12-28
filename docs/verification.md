# Verification

Checks used Windows, Node.js 26.13.1 and an isolated Python 3.11 environment.
No provider credentials, cloud deployment or blockchain transactions were used.

| Check | Result |
| --- | --- |
| Frontend clean install | Passed: 606 packages |
| Production frontend build | Passed; large-bundle and old Browserslist warnings remain |
| Frontend tests | 28 passed across 7 files |
| Changed landing/login lint | Passed |
| Python syntax | 163 sources parsed |
| Documentation/source guard | Passed: 8 documents, local links and 3 Mermaid blocks |
| Local landing screenshot | Captured from the production preview and visually inspected |

The first test run had three failures caused by Node's host localStorage.
The test environment now supplies isolated browser storage; the full suite
passed on rerun. This does not change production authentication behavior.

## Reproduce

```sh
cd vendor-guardian
npm ci
npm run build
npm test -- --maxWorkers=1 --no-file-parallelism
cd ..
node scripts/check-portfolio.mjs
```

## Remaining Limits

Full-repository ESLint, backend pytest/Ruff, model benchmarks, migrations,
Redis delivery, Docker, Helm and deployment were not verified. Several backend
routes lack authentication and the development JWT default must not be used
publicly. The migration chain does not create every table it later alters.
Seed scripts reset tables and must only target disposable databases.

Synthetic risk scores, timelines and demonstration incidents are not live
intelligence, calibrated failure probabilities or compliance certification.
The frontend Dockerfile referenced by image publishing is missing.
See [architecture](architecture.md) and [local setup](local-development.md).
