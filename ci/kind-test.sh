#!/usr/bin/env bash
set -euo pipefail
# Only touch the disposable cluster provisioned by CI.
[[ "$(kubectl config current-context)" == kind-hostops-ci ]]
kubectl create namespace smart-hostel
k() { kubectl -n smart-hostel "$@"; }
trap 'k get pods; k get events --sort-by=.lastTimestamp | tail -20' ERR
kind load docker-image --name hostops-ci smarthostel-backend:local smarthostel-frontend:local
password=$(openssl rand -hex 24)
url="postgresql://smarthostel:$password@postgres:5432/smarthosteldb"
k create secret generic smart-hostel-secret --from-literal=POSTGRES_PASSWORD="$password" \
  --from-literal=DATABASE_URL="$url" --from-literal=JWT_SECRET="$(openssl rand -hex 32)"
kubectl apply -k k8s
k rollout status deployment/postgres --timeout=180s
k port-forward svc/postgres 15432:5432 &
db_pid=$!
trap 'kill "$db_pid" "${web_pid:-}" 2>/dev/null || true' EXIT
for i in {1..30}; do
  if (echo >/dev/tcp/localhost/15432) 2>/dev/null; then break; fi
  sleep 1
done
export DATABASE_URL="${url/postgres:5432/127.0.0.1:15432}"
(cd backend && npx prisma migrate deploy)
k rollout restart deployment/backend
k rollout status deployment/backend --timeout=180s
k rollout status deployment/frontend --timeout=180s
k port-forward svc/frontend 18080:80 &
web_pid=$!
curl -fsS --retry 10 --retry-connrefused http://127.0.0.1:18080/readyz | jq -e '.db == "connected"'
node backend/tests/kind.cjs

# Restore a logical backup into a new database inside this disposable cluster.
k exec deployment/postgres -- sh -ec '
  export PGUSER="$POSTGRES_USER"
  file=$(mktemp)
  trap "rm -f $file" EXIT
  pg_dump -Fc -f "$file" "$POSTGRES_DB"
  createdb verify_restore
  pg_restore --exit-on-error --single-transaction -d verify_restore "$file"
  total=$(psql -XAt -v ON_ERROR_STOP=1 -d verify_restore -c "SELECT sum(amount) = 100 AND count(*) = 3 FROM \"Payment\"")
  test "$total" = t
'
