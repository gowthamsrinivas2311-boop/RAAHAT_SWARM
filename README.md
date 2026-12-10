# Raahat Swarm

> **"A swarm of AI agents that gets relief where it's needed, by the safest route."**

## Problem Statement
During floods and cyclones across India, relief logistics break down due to rapidly changing weather hazards, fragmented warehouse inventory, blocked road corridors, and manual dispatch bottlenecks. **Raahat Swarm** coordinates essential supply distribution autonomously through five specialized AI agents across a national network.

## Sample Data Disclaimer
All facility names (14 regional depots, 60 relief centers, 30 fleet vehicles), inventory counts, and the Bay of Bengal cyclone track scenario are **sample data** generated for demonstration purposes. They do not represent live operational government or defense feeds.

## Agent Roster

| Agent | Devanagari | Meaning | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **DRISHTI** | दृष्टि | Vision | Monitor | Watches weather, flags hazards |
| **BHANDAR** | भंडार | Storehouse | Inventory | Tracks stock across depots |
| **MARG** | मार्ग | Path | Routing | Plots hazard-free routes |
| **DOOT** | दूत | Messenger | Dispatch | Dispatches vehicles and alerts |
| **SARATHI** | सारथी | Charioteer | Orchestrator | Orchestrates the swarm |

## Architecture

```mermaid
flowchart LR
  User["Dashboard / Telegram"] --> SARATHI["SARATHI (Orchestrator)"]
  SARATHI --> DRISHTI["DRISHTI (50-Pt Weather & Hazards)"]
  SARATHI --> BHANDAR["BHANDAR (14 Depots Inventory)"]
  SARATHI --> MARG["MARG (OSRM Safe Routing)"]
  SARATHI --> DOOT["DOOT (Atomic Dispatch & Notify)"]
  DRISHTI --> DB[("Supabase Postgres + Realtime")]
  BHANDAR --> DB
  MARG --> DB
  DOOT --> DB
  DOOT --> TG["Telegram Bot API"]
```

## Try It in 60 Seconds
1. Open the live dashboard (no login required — an anonymous session is created automatically).
2. Click **CONTINUE** on the dark brand screen to view the 5-agent intro sequence.
3. Choose a scenario (**Assam Floods**, **Kerala Floods**, or **Odisha Cyclone (Sample)**) and click **RUN DEMO SCENARIO**.
4. Watch **05 SWARM LOG** at the bottom as agents coordinate, toggle **Show routing reasoning** in the right rail to see rejected vs. chosen corridors, and inspect the live Impact KPIs in the header.
5. *(Optional)* Scan the QR code or click **OPEN IN TELEGRAM** under **02 TELEGRAM** to receive live dispatch alerts on `@RaahatSwarmBot`.

## Data Sources & Licenses
- **India Outer Boundary & State/UT Boundaries**: [DataMeet Community Maps of India](https://github.com/datameet/maps) (`Country/india-soi.geojson` and `website/docs/data/geojson/states.geojson`, Survey of India depiction including Jammu & Kashmir, Ladakh, and Arunachal Pradesh), licensed under the **MIT License** (Copyright DataMeet India community), simplified for web delivery into `public/data/india-boundary.geojson` and `public/data/india-states.geojson`.
- **Rivers & Lake Centerlines**: [Natural Earth 1:10m Rivers](https://github.com/nvkelso/natural-earth-vector) (`ne_10m_rivers_lake_centerlines.geojson`), **Public Domain**, clipped and simplified into `public/data/india-rivers.geojson`.
- **Basemap Vector Tiles**: CARTO Positron vector style (`basemaps.cartocdn.com`), restyled dynamically for Cartographic Light and Monsoon Ink Dark themes.
- **Weather Telemetry**: [Open-Meteo](https://open-meteo.com/) batched forecast API across 50 national monitoring points.
- **Road Routing**: [OSRM Public Demo Server](https://router.project-osrm.org/) (`alternatives=true`) with response caching and regional detour fallbacks.

## Setup & Environment Variables
Copy `.env.example` to `.env.local` and configure:
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`

Run `supabase/migrations/001_initial_schema.sql`, `supabase/migrations/002_part2_schema.sql`, and `supabase/seed.sql` in your Supabase SQL Editor (or run `npm run seed:apply`).

## Running Tests
```bash
npm test
```

## Real vs. Simulated
- **Real**: Live weather telemetry (50-pt Open-Meteo), real road routing (OSRM), geospatial intersection & cyclone cone buffering (`@turf/turf`), live LLM reasoning (Google Gemini), Postgres/Realtime sync + atomic vehicle/inventory RPCs (Supabase), Telegram Bot API alerts, and browser GPS on `/driver`.
- **Simulated**: Vehicle progress along routes (`/api/sim/tick` with `SIM_TIME_COMPRESSION=12`), SLA countdown timers in simulated minutes, people-served estimate (`4 persons/kit`), and scenario hazard injections (`Assam Flood`, `Kerala Flood`, `Odisha Cyclone` sample track).

## Known Limitations
- Telegram notifications require mobile data/internet connectivity; a production deployment would add SMS/USSD fallback for offline responders.
- OSRM public demo server has rate limits; cached regional fallback routes are used if OSRM is unreachable.
