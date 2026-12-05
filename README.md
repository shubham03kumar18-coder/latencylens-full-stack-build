# LatencyLens

LatencyLens is a local, synthetic microservice observability demo. It simulates latency, estimates risk using explainable heuristics, and visualizes how a slow dependency can affect callers. **All displayed telemetry is demo data.** Forecasts are experimental estimates, not validated predictions or guarantees.

## Local demo

Install dependencies with `pnpm install`, then run `pnpm dev` and open `/dashboard`. No Supabase credentials or paid APIs are needed. The simulation advances every two seconds while the page is open. A rolling window of 30 observations per service and recent events are stored in browser localStorage. Reset clears the current demo history and starts a new simulation. Data remains in the current browser only.

Select **Chaos lab**, choose a scenario and start an injection. Pause, resume or stop it; select **Service topology** and a node to inspect its metrics and forecasts. The graph's arrows point from callers to dependencies; simulated latency and risk propagate in the reverse direction.

## Prediction model

EMA uses alpha 0.3. Slope is the EMA change per second. Three consecutive positive or negative changes above 0.5ms indicate a rising or recovering trend. The score combines latency above baseline, positive slope, error rate and trend persistence; dependency risk uses edge coefficients and the strongest path rather than summing overlapping paths. Forecasts extrapolate a bounded slope over 15, 30 and 60 seconds. These are simple deterministic heuristics, not machine learning.

## Verification

Run `pnpm exec tsc --noEmit` and `node --experimental-strip-types --test tests/engine.test.ts` (Node 24). The app uses Next.js App Router, TypeScript, React Flow and Recharts and can be deployed to Vercel.

## Current scope and limitations

This is the first local-demo milestone. Supabase persistence, authentication, RLS, service management, production ingestion, full historical analytics, GitHub delivery and production deployment are not yet implemented. No real service or production telemetry is changed. Browser tabs run independent simulations. A production URL and repository URL have not been created or verified.
