# HostOps engineering review

Reviewed the API and client source tree, with focused inspection of routing, admission, occupancy, billing, authentication, probes, migrations and delivery. This is a targeted review, not a production certification.

## Invariants checked in CI

| Area | Failure mode | Guard |
| --- | --- | --- |
| Staff data | A signed student token could reach global dashboard and summary handlers. | Require ADMIN or STAFF. Test all three paths as a student. |
| Occupancy | A partial edit without roomId decremented the existing room count. | Treat omission as unchanged and null as unassignment. Lock the resident before reading the old assignment. |
| Capacity | A direct assignment could exceed available beds. | Check the result of the locked room increment in the same transaction. Roll back the resident write on conflict. |
| Payments | Concurrent requests read the same balance before either transaction started. | Lock the invoice before reading payments. Race two payments of 80 against a balance of 100 and verify exactly one succeeds. |
| Probes | API rate limiting could affect readiness checks. | Mount the limiter on /api and keep the probes separate. |

## Reproduction

The CI workflow builds local images and starts a fresh kind cluster on a disposable runner. The script in ci/kind-test.sh refuses any other context and expects a fresh namespace. It loads the images, applies Kustomize, forwards PostgreSQL to the runner for Prisma migrations, waits for rollouts and sends HTTP requests through the frontend service. Tests use synthetic data. The CI cluster is removed after the job.

The run exercises Nginx, Express and PostgreSQL together. It does not verify an external ingress controller, TLS, enforcement of NetworkPolicy, actual autoscaling or AWS. The architecture simulator and video illustrate an outage, not a captured incident.

## Before a live deployment

1. Reconcile stored occupancy with assigned residents before relying on counters. The code changes prevent new drift but do not rewrite existing records.
2. Apply migrations before the new API starts. The numeric(14,2) conversion takes exclusive table locks. Schedule a maintenance window and review historical values first. Clients should send one UUID requestKey per payment and reuse it on retries for the same invoice. Legacy requests without a key remain non-idempotent.
3. Existing tokens require a new login after this upgrade. Password changes increment the session version and forced password changes are checked server-side. Browser tokens still use local storage.
4. Scheduled runs claim a database half-hour slot under a transaction-scoped advisory lock. Manual runs share the lock and skip the slot check. Attendance messages use a fixed summary to keep external calls outside the transaction. The job no longer commits partial results if a check fails.
5. The kind test restores a logical backup into a separate database and checks the payment count and sum. Arrange encrypted off-host retention before storing real records.
6. Use immutable image references, a production storage class and tested backup restoration. Keep demo seeds out of production migrations. Test DNS, ingress and egress with a policy-enforcing network plugin. The current backend policy only allows database and DNS egress, so external AI requests need a deliberate egress design.
