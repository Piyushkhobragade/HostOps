#!/usr/bin/env bash
# Run on a host with Docker Compose v2 and a configured .env.
set -euo pipefail
cd "$(dirname "$0")"
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 180
curl --fail --silent --show-error --retry 5 --retry-connrefused http://127.0.0.1/readyz
