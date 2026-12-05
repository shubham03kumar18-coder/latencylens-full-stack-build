# LatencyLens

LatencyLens simulates microservice latency and visualizes how slow dependencies can affect callers. **Telemetry and forecasts are synthetic heuristics**, not production measurements or validated predictions.

## Using the application

- `/demo` is a local simulation; its rolling history is stored in the browser and does not require an account.
- `/dashboard` requires Supabase email/password authentication. Signed-in users can create projects, services and dependencies, simulate a project topology, and save completed experiment snapshots. Services can be edited or removed, and dependencies can be removed. Removing a service may also remove related data.
- The saved workspace stores topology and completed snapshot summaries in Supabase. The running simulation still executes in the browser; it is not live production telemetry. Simulation metrics and events are not continuously persisted.

Start the development server with `pnpm install` and `pnpm dev`. The authenticated workspace requires the project's Supabase URL and publishable key. Database schema and row-level security must be provisioned separately; migrations are not currently checked into this repository.

## Prediction model

EMA uses alpha 0.3. Slope is the EMA change per second. Three consecutive positive or negative changes above 0.5ms indicate a rising or recovering trend. The score combines latency above baseline, positive slope, error rate and trend persistence. Dependency risk uses edge coefficients and the strongest path; forecasts extrapolate a bounded slope over 15, 30 and 60 seconds. These are deterministic heuristics, not machine learning.

## Verification

Run `pnpm exec tsc --noEmit` and `node --experimental-strip-types --test tests/engine.test.ts tests/topology.test.ts` with Node 24.

## Current limitations

There is no production telemetry ingestion, complete incident workflow, or historical analytics. Topology cycle checks run in the server action and are not a database-level guarantee against concurrent or direct writes. Browser tabs run independent simulations. Production deployment has not been verified.
