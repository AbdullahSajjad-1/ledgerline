# Ledgerline

A CI/CD project built around a MERN expense tracker, for CSC-341 DevOps and Cloud Computing Foundations at Beaconhouse National University (Fall 2026).

## Credit

The application is [expense-tracker-mern](https://github.com/bradtraversy/expense-tracker-mern) by Brad Traversy, imported from commit `47d3c02`. Its `package.json` declares the MIT licence. The first commit in this repository is that imported code; the DevOps work is added on top of it.

## Run it with Docker

```bash
docker compose up --build
```

| Address | What it is |
| --- | --- |
| http://localhost:8080 | The app |
| http://localhost:3001/d/ledgerline | Grafana dashboard |
| http://localhost:9090/alerts | Prometheus alerts |

This starts five containers: `web` (nginx with the React build), `api` (Express), `mongo`, which keeps its data on a volume, `prometheus` and `grafana`.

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

**CI** (`.github/workflows/ci.yml`) runs on every pull request: lint, API tests, web tests, the React build, and a job that starts the Compose stack, then deploys a good release and a broken one to a temporary Kubernetes cluster to prove the rollback works.

**CD** (`.github/workflows/cd.yml`) runs when a pull request is merged into `staging` or `production`:

| Branch | What happens |
| --- | --- |
| `staging` | Builds both images, tags them with the commit SHA, pushes them to GitHub Container Registry, deploys them to Kubernetes and checks them, then marks them as tested |
| `production` | Releases the images already tested in staging, without rebuilding |

The cluster is [kind](https://kind.sigs.k8s.io), a small Kubernetes that runs inside Docker. CD creates it if it is not there.

By default the deploy job runs on a temporary GitHub machine, so the release is checked there and then removed. To deploy to a machine that stays up, install Docker, kind and kubectl on it, register it as a self-hosted runner, and set the `DEPLOY_RUNNER` repository variable to its label. Staging uses port 8081 and production port 8080.

### Kubernetes files

| Path | What it holds |
| --- | --- |
| `k8s/base` | The app: `web`, `api` and `mongo` with its storage |
| `k8s/overlays/staging`, `k8s/overlays/production` | What differs: namespace, port, and autoscaling in production |
| `k8s/kind.yaml` | The cluster and the ports it opens on your machine |
| `monitoring` | Prometheus and Grafana, with settings shared by Compose and Kubernetes |

Autoscaling needs the Kubernetes metrics server, which kind does not include. Without it, production stays at two API copies.

### Health checks

| URL | Meaning |
| --- | --- |
| `/health` | The API process is running |
| `/ready` | The API is connected to the database |

### Monitoring

The API reports its traffic, errors, response times, memory and CPU at `/metrics`. Prometheus reads this from every API copy every 10 seconds, and Grafana shows it on the Ledgerline dashboard. nginx does not pass `/metrics` on, so it is not public.

| Alert | Fires when |
| --- | --- |
| `ApiDown` | Prometheus cannot reach the API for 30 seconds |
| `HighErrorRate` | More than 5% of requests fail for a minute |
| `SlowRequests` | 1 in 20 requests takes over a second for two minutes |

To see an alert fire, run `docker compose stop api`, wait about a minute and open the alerts page. `docker compose start api` clears it.

### Rollback

New pods must pass their health checks before the old ones stop, so a broken release does not take the app down. `scripts/deploy.sh` then checks the release with `scripts/smoke-test.sh`. If anything fails, it runs `kubectl rollout undo` to go back to the previous version and fails the run.

To roll back by hand:

```bash
kubectl -n production rollout history deployment/api   # list the releases
kubectl -n production rollout undo deployment/api
kubectl -n production rollout undo deployment/web
```

This brings back the previous images. It does not undo changes to the ConfigMap or the database.

To see the rollback work on your own machine (needs kind, and ports 8080, 8081, 9090 and 3001 free):

```bash
docker compose build
scripts/test-rollback.sh
```
