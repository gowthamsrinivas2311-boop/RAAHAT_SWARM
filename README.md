# Raahat Swarm

> **"A swarm of AI agents that gets relief where it's needed, by the safest route."**

## Problem Statement
During floods and cyclones across India, relief logistics break down due to rapidly changing weather hazards, fragmented warehouse inventory, blocked road corridors, and manual dispatch bottlenecks. **Raahat Swarm** coordinates essential supply distribution autonomously through five specialized AI agents.

## Agent Roster

| Agent | Meaning | Role |
| :--- | :--- | :--- |
| **DRISHTI** (दृष्टि) | Vision / Sight | Monitors batched Open-Meteo weather across 15 Indian points and flags flood/wind hazard polygons. |
| **BHANDAR** (भंडार) | Store / Depot | Queries warehouse inventory, filters by sufficient stock, and ranks depots by distance (with inter-region fallback). |
| **MARG** (मार्ग) | Path / Route | Computes OSRM driving routes with `alternatives=true` and rejects any path intersecting active hazards. |
| **DOOT** (दूत) | Messenger | Assigns the nearest idle vehicle, creates deliveries, and dispatches alerts via Telegram + Notification Feed. |
| **SARATHI** (सारथी) | Charioteer | Orchestrates the swarm using Groq tool-calling/reasoning with deterministic fallback and escalation. |

## Architecture

```mermaid
flowchart LR
  User["Dashboard / Telegram"] --> SARATHI["SARATHI (Orchestrator)"]
  SARATHI --> DRISHTI["DRISHTI (Weather & Hazards)"]
  SARATHI --> BHANDAR["BHANDAR (Inventory)"]
  SARATHI --> MARG["MARG (Safe Routing)"]
  SARATHI --> DOOT["DOOT (Dispatch & Notify)"]
  DRISHTI --> DB[("Supabase Postgres + Realtime")]
  BHANDAR --> DB
  MARG --> DB
  DOOT --> DB
  DOOT --> TG["Telegram Bot API"]
```

## Try It in 60 Seconds
1. Open the live dashboard (no login required — an anonymous session is created automatically).
2. Click **Run Demo Scenario** in the left panel.
3. Watch **LIVE SWARM TELEMETRY** at the bottom as DRISHTI, BHANDAR, MARG, DOOT, and SARATHI coordinate.
4. Watch the map zoom to Assam, display the red flood hazard, draw the cyan safe route, and move the vehicle to the relief center.
5. *(Optional)* Click **Connect Telegram Bot** to receive live dispatch alerts on your phone via `@RaahatSwarmBot`.

## Setup & Environment Variables
Copy `.env.example` to `.env.local` and configure:
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_FALLBACK_MODEL`
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`

Run the SQL in `supabase/migrations/001_initial_schema.sql` and `supabase/seed.sql` in your Supabase SQL Editor.

## Running Tests
```bash
npm test
```

## Real vs. Simulated
- **Real**: Live weather telemetry (Open-Meteo), real road routing (OSRM), real geospatial intersection checks (`@turf/turf`), live LLM reasoning (Groq), real database & Realtime sync (Supabase), real Telegram Bot API alerts, and real browser GPS on `/driver`.
- **Simulated**: Vehicle movement along routes in the main dashboard (`/api/sim/tick` with `SIM_TIME_COMPRESSION=12`) and manual hazard injection (`Inject Hazard`) for reliable 60-second demos.

## Known Limitations
- Telegram notifications require mobile data/internet connectivity; a production deployment would add SMS/USSD fallback for offline responders.
- OSRM public demo server has rate limits; cached regional fallback routes are used if OSRM is unreachable.
