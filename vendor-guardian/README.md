# Vendor Guardian Frontend

React 18 + TypeScript + Vite interface for the Third Eye prototype.
See the [root README](../README.md), [local setup](../docs/local-development.md),
and [upstream attribution](../docs/provenance.md).

```bash
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:8080/login. Sign-in renders without services; authenticated
pages require FastAPI. URLs default to localhost and can be overridden using
`.env.local.example` copied to `.env.local`. Never put provider secrets in `VITE_*`
variables: they become public browser code.

```bash
npm run build
npm run lint
npm run test
```

Completed checks and unrun verification are in [verification](../docs/verification.md).
