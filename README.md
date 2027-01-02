# Ledgerline

A CI/CD project built around a MERN expense tracker, for CSC-341 DevOps and Cloud Computing Foundations at Beaconhouse National University (Fall 2026).

## Credit

The application is [expense-tracker-mern](https://github.com/bradtraversy/expense-tracker-mern) by Brad Traversy, imported from commit `47d3c02`. Its `package.json` declares the MIT licence. The first commit in this repository is that imported code; the DevOps work is added on top of it.

## Architecture

![Laptops push to GitHub. GitHub Actions tests the change, pushes the images to GitHub Container Registry and tells the AWS server to deploy them. The server runs staging, production and the monitoring on Kubernetes, and keeps receipts and database backups in an S3 bucket.](docs/architecture.png)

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

**CI** (`.github/workflows/ci.yml`) runs on every pull request: lint, API tests, web tests, the React build, the Terraform files, and a job that starts the Compose stack, then deploys a good release and a broken one to a temporary Kubernetes cluster to prove the rollback works.

**CD** (`.github/workflows/cd.yml`) runs when a pull request is merged into `staging` or `production`:

| Branch | What happens |
| --- | --- |
| `staging` | Builds both images, tags them with the commit SHA, pushes them to GitHub Container Registry, deploys them to Kubernetes and checks them, then marks them as tested |
| `production` | Releases the images already tested in staging, without rebuilding |

Where it deploys depends on one repository variable, `AWS_ROLE_ARN`:

- **Set:** to the AWS server that [`infra/`](infra/README.md) creates. The workflow signs in without a stored key and asks AWS Systems Manager to run `scripts/deploy.sh` on the server.
- **Not set:** to [kind](https://kind.sigs.k8s.io), a small Kubernetes inside Docker, on the machine that runs the job. That is a temporary GitHub machine, so the release is checked there and then removed.

### Kubernetes files

| Path | What it holds |
| --- | --- |
| `k8s/base` | The app: `web`, `api`, `mongo` with its storage, the Secret and the Ingress |
| `k8s/overlays/staging`, `k8s/overlays/production` | What differs: namespace, address, port, and autoscaling in production |
| `k8s/aws` | The daily database backup, used only on AWS |
| `k8s/kind.yaml` | The cluster and the ports it opens on your machine |
| `monitoring` | Prometheus and Grafana, with settings shared by Compose and Kubernetes |

The Ingress and autoscaling need Traefik and the Kubernetes metrics server. The AWS server has both. kind has neither, so there the app opens through its port and production stays at two API copies.

### Receipts and backups

On AWS, a private S3 bucket holds two kinds of files. Both are deleted after 7 days.

| Folder | What it holds |
| --- | --- |
| `receipts/` | The JPG, PNG or PDF (up to 5 MB) that someone attached to a transaction. MongoDB only stores its type. The API saves and opens the file, so the bucket is never public |
| `backups/production/` | A copy of the production database, made every day at 12:00 UTC by the `mongo-backup` job |

Both are off unless the `S3_BUCKET` repository variable is set. Without it, adding a receipt shows a message and the rest of the app works as usual. The app has no login, so anyone who can open it can see and add receipts: use made-up ones.

To make a backup now, on the server:

```bash
kubectl -n production create job --from=cronjob/mongo-backup backup-now
kubectl -n production logs job/backup-now --follow
```

To put one back, follow the steps at the top of `scripts/restore-backup.sh`. This replaces the current transactions.

### Health checks

| URL | Meaning |
| --- | --- |
| `/health` | The API process is running |
| `/ready` | The API is connected to the database |

### Walkthrough page

The **Walkthrough** tab in the app shows the whole system in eleven steps, with a live map of the pods, links to the live sites, the pipeline, the AWS server, the S3 bucket, Grafana and Prometheus, and the commands to run. It updates every 3 seconds, and the bar at the top turns red when an alert fires. The steps are in `client/src/components/steps.js`.

The API reads Prometheus and the list of pods for the page (`controllers/system.js`). Visitors only get a few numbers and the pod names, so Prometheus, Grafana and Kubernetes themselves stay closed to the public. The API may only list pods in its own namespace (`k8s/base/api-access.yaml`). The AWS links only work for people who can sign in to our AWS account.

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
