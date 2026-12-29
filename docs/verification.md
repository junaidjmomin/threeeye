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

The original local checks did not verify full-repository ESLint, backend
pytest/Ruff, model benchmarks, migrations, Redis delivery, Docker, Helm or
deployment. Remote CI findings are recorded below. Several backend
routes lack authentication and the development JWT default must not be used
publicly. The migration chain does not create every table it later alters.
Seed scripts reset tables and must only target disposable databases.

Synthetic risk scores, timelines and demonstration incidents are not live
intelligence, calibrated failure probabilities or compliance certification.
The frontend Dockerfile referenced by image publishing is missing.
See [architecture](architecture.md) and [local setup](local-development.md).

## Remote CI Inspection

The following runs were inspected at revision
`87d63eacea002a087e6fa6b4f85843afc6c56325`; this is evidence for that revision,
not a successful rerun of the workflow changes.

| Run | Observed result |
| --- | --- |
| [Legacy CI 52349494682](https://github.com/junaidjmomin/third-eye/actions/runs/52349494682) | Frontend ESLint and Vitest passed. Backend dependencies installed and PostgreSQL/Redis services started, but Ruff failed with 13 findings; pytest and coverage upload were skipped. |
| [Build 52349493446](https://github.com/junaidjmomin/third-eye/actions/runs/52349493446) | Workflow rejected before any jobs ran. The unquoted input description contained `default: git SHA`, which is invalid YAML. |

The Ruff findings were four `I001`, four `N806`, three `E402`, one `E501`, and
one `F401`, across `app/api/v1/predictive_risk.py`, `app/api/v1/reports.py`,
`app/api/v1/router.py`, `app/api/v1/vendors.py`, `app/main.py`, and
`app/models/incident.py` under `backend/`. These were source-level blockers,
not a reason to relax lint rules or skip tests. Backend pytest remains unverified
by this run; `ci.yml` and its backend gates are unchanged.

Before the bounded fixes below, local `ruff check --no-cache --statistics app tests` with Ruff 0.15.15 reproduced
the same 13 findings and exited with status 1. Both workflow files passed YAML
parsing. Both tag scripts passed Bash syntax checks, and their tag logic passed
18 valid/invalid input cases with output captured directly. Documentation checks
passed for 8 documents and 23 local links; repository hygiene checked 376 files
with no findings.

The build description is now quoted. Both tag steps use environment variables
rather than interpolating manual input into shell source, validate Docker tag
characters, and retain the existing eight-character tag behavior. Local YAML
parsing is not an image-build or deployment test. Publishing remains manual and
requires owner-configured AWS/ECR access; the frontend Dockerfile is still missing.
No image builds, pushes, deployment, or credential-dependent checks were run.

## Verified CI Rerun

After the lint repairs, [CI run 52351800286](https://github.com/junaidjmomin/third-eye/actions/runs/52351800286)
passed both jobs: backend Ruff and **85 pytest tests**, plus frontend ESLint
and **28 Vitest tests**. The separate [portfolio workflow](https://github.com/junaidjmomin/third-eye/actions/runs/52351800287)
also passed its documentation/hygiene and production frontend checks.
These results apply to code commit `2df4352`; image publishing and deployment
remain manual, untested workflows.

## Bounded Backend Lint Repair

All 13 findings were fixed within the six source files listed above. With Ruff
0.15.15, `ruff check --no-cache app tests` now passes. No lint rules, test files,
or CI gates were changed.

The backend path bootstrap still precedes route imports, preserving transitive
`services/` imports. Its path expression is inlined rather than assigned between
imports. Report-generation imports remain function-local; the sorted playbook
import itself imports the provider abstraction before provider creation occurs.

Service-free checks compiled all six files, compared normalized ASTs for the
other five files, verified path-bootstrap behavior with three initial path
states, and confirmed identical fallback-report output for 12 cases across all
six report types. These checks do not import the application or replace pytest.
Backend pytest subsequently passed in the linked CI rerun (85 tests). No
databases, services, or providers were started locally.
