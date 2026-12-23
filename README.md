# Ledgerline

A CI/CD project built around a MERN expense tracker, for CSC-341 DevOps and Cloud Computing Foundations at Beaconhouse National University (Fall 2026).

## Credit

The application is [expense-tracker-mern](https://github.com/bradtraversy/expense-tracker-mern) by Brad Traversy, imported from commit `47d3c02`. Its `package.json` declares the MIT licence. The first commit in this repository is that imported code; the DevOps work is added on top of it.

## Run it with Docker

```bash
docker compose up --build
```

Open http://localhost:8080. This starts three containers: `web` (nginx with the React build), `api` (Express) and `mongo`, which keeps its data on a volume.

## Run it without Docker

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

`feat/...` or `fix/...` → `dev` → `staging` → `production`. Every step is a pull request that needs one approval and passing CI.

## Pipeline

**CI** (`.github/workflows/ci.yml`) runs on every pull request: lint, API tests, web tests, the React build, and a Docker job that deploys a good release and then a broken one to prove the rollback works.

**CD** (`.github/workflows/cd.yml`) runs when a pull request is merged into `staging` or `production`:

| Branch | What happens |
| --- | --- |
| `staging` | Builds both images, tags them with the commit SHA, pushes them to GitHub Container Registry, deploys and checks them, then marks them as tested |
| `production` | Releases the images already tested in staging, without rebuilding |

By default the deploy job runs on a temporary GitHub machine, so the release is checked there and then removed. To deploy to a machine that stays up, register a self-hosted runner on it and set the `DEPLOY_RUNNER` repository variable to its label. Staging uses port 8081 and production port 8080.

### Health checks

| URL | Meaning |
| --- | --- |
| `/health` | The API process is running |
| `/ready` | The API is connected to the database |

### Rollback

`scripts/deploy.sh` checks each release with `scripts/smoke-test.sh`. If a check fails, it puts the previous version back and fails the run. To roll back by hand, deploy an earlier commit's tag on the machine that runs the app:

```bash
IMAGE_PREFIX=ghcr.io/abdullahsajjad-1/ledgerline scripts/deploy.sh production <commit SHA>
```

To see the rollback work on your own machine:

```bash
docker compose build
scripts/test-rollback.sh
```
