# HostOps

HostOps manages hostel admissions, rooms, attendance, fees and maintenance. The web client uses React and TypeScript. The API uses Express and Prisma with PostgreSQL.

## Interactive architecture

Open [the standalone simulator](frontend/public/architecture/index.html) locally in a browser or visit /architecture/ on the running frontend. Drag to rotate. Switch from Compose to Kubernetes, disconnect PostgreSQL and increase API replicas to ten. Readiness stays at 503 until the database returns. The simulator uses no live data or cloud resources.

## Run with Docker Compose

Use Docker Compose v2 with --wait support. From a fresh clone on Linux or macOS, generate local credentials once. Keep them with the database volume. Changing the environment file alone does not rotate an existing database password.

```bash
git clone https://github.com/Piyushkhobragade/HostOps.git
cd HostOps
(umask 077 && set -C && printf 'POSTGRES_PASSWORD=%s\nJWT_SECRET=%s\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 32)" > .env)
bash setup-aws.sh
docker compose exec backend npx --yes prisma@5.10.0 migrate deploy
curl -fsS http://localhost/readyz
```

The setup script starts the stack on the current Docker host. It leaves schema migrations and account creation to the operator. Readiness checks database connectivity only. Keep the demo on a trusted network and use synthetic records.

## Request path

Nginx serves the browser bundle on port 80 and forwards /api/ requests to backend on port 3000. Prisma connects to postgres on port 5432 over the Compose network. Only Nginx publishes a host port. Recreate Nginx if the backend container IP changes.

- GET /healthz checks the API process.
- GET /readyz checks PostgreSQL connectivity.
- GET /api/residents without authentication should return HTTP 401.

## Delivery and infrastructure

Pull requests to main and dev run CI. Pushes to main reuse CI before publishing frontend and backend images to GHCR. Publishing does not trigger an EC2 deployment.

The k8s directory contains Kustomize manifests. Ingress sends traffic through the frontend proxy. The Helm chart is a separate deployment option. Terraform describes AWS infrastructure. These configurations do not establish that any cluster or EC2 instance is running. Review credentials, migration jobs, storage and network policies before using them.

Monitoring examples live under monitoring/. Compose does not start Prometheus or Grafana.


## Kubernetes setup

For a fresh installation, create the smart-hostel namespace and provision an Opaque Secret named smart-hostel-secret there before starting workloads. Both Helm and Kustomize expect POSTGRES_PASSWORD, DATABASE_URL and JWT_SECRET (at least 32 random bytes). Use the same database password in the URL, URL-encoded if needed. The default database is smarthosteldb on postgres:5432 with user smarthostel. GEMINI_API_KEY is optional.

For existing installations, back up the database and migrate credentials before upgrading. A Helm upgrade can delete the formerly chart-owned Secret. Arrange external provisioning and verify the Secret after upgrade. Rotate any previously committed credentials in PostgreSQL itself and replace the JWT signing secret. Existing sessions will expire.

Run backend tests with `cd backend && npm ci && npx prisma generate && npm run build && npm test`. CI also renders both Kubernetes configurations.

For AWS plans, set allowed_ssh_cidr to the administrator's IPv4 address with a /32 prefix. The instance requires IMDSv2. No Terraform apply runs in CI.
