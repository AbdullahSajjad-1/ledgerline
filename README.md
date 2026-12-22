# Ledgerline

A CI/CD project built around a MERN expense tracker, for CSC-341 DevOps and Cloud Computing Foundations at Beaconhouse National University (Fall 2026).

## Credit

The application is [expense-tracker-mern](https://github.com/bradtraversy/expense-tracker-mern) by Brad Traversy, imported from commit `47d3c02`. Its `package.json` declares the MIT licence. The first commit in this repository is that imported code; the DevOps work is added on top of it.

## Run it locally

You need Node.js and a MongoDB database.

```bash
cp config/config.env.example config/config.env   # then set MONGO_URI
npm ci
npm ci --prefix client
npm run dev
```

The React app runs on http://localhost:3000 and the API on http://localhost:5000.

| Command | What it does |
| --- | --- |
| `npm run dev` | API and React app together |
| `npm run server` | API only |
| `npm run client` | React app only |
| `npm run build --prefix client` | Production build of the React app |
| `npm run lint` | Lint the API (add `--prefix client` for the React app) |
| `npm test` | API tests (add `--prefix client` for the React app) |
| `npm start` | API; also serves the React build when `NODE_ENV=production` |

The API tests need MongoDB running. They use and empty a separate `ledgerline_test` database; set `TEST_MONGO_URI` to use a different one.

## Branches

`feat/...` or `fix/...` → `dev` → `staging` → `production`. Every step is a pull request that needs one approval. CI (`.github/workflows/ci.yml`) runs lint, API tests, web tests and the React build on each one.
