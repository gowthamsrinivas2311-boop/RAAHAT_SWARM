<div align="center">

# RAAHAT SWARM &nbsp; राहत

**A swarm of AI agents that gets relief where it's needed, by the safest route.**

![Next.js](https://img.shields.io/badge/Next.js-App_Router-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres_+_Realtime-3ECF8E?logo=supabase&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-function_calling-4285F4?logo=googlegemini&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-black?logo=vercel)

**[Live demo](https://YOUR-APP.vercel.app)** &nbsp;|&nbsp; **[Telegram bot](https://t.me/RaahatSwarmBot)** &nbsp;|&nbsp; **[LinkedIn write-up](https://www.linkedin.com/YOUR-POST)** &nbsp;|&nbsp; **[Prompt strategy](docs/PROMPT_STRATEGY.md)**

Built for **PromptWars x NIAT_SVYASA** - challenge: *Autonomous Emergency Response & Supply Chain Logistics Swarm*

![Raahat Swarm dashboard](docs/screenshots/dashboard-light.png)

</div>

---

## Contents

1. [The problem](#the-problem)
2. [The solution](#the-solution)
3. [How it maps to the challenge](#how-it-maps-to-the-challenge)
4. [Try it in 60 seconds](#try-it-in-60-seconds)
5. [Meet the swarm](#meet-the-swarm)
6. [How one mission works](#how-one-mission-works)
7. [Architecture](#architecture)
8. [Key features](#key-features)
9. [Engineering quality](#engineering-quality)
10. [Tech stack](#tech-stack)
11. [Setup](#setup)
12. [API reference](#api-reference)
13. [Project structure](#project-structure)
14. [Real vs simulated](#real-vs-simulated)
15. [Data sources and licenses](#data-sources-and-licenses)
16. [Known limitations and roadmap](#known-limitations-and-roadmap)

---

## The problem

During floods and cyclones in India, relief logistics break down for four reasons: weather hazards change faster than plans, inventory is scattered across depots, road corridors get cut off, and dispatch is still largely manual. The result is supplies that exist but do not arrive, or arrive late, or travel along roads that are already under water.

## The solution

**Raahat Swarm** (*raahat* means relief) is an AI-powered command center in which five specialised agents coordinate relief distribution end to end across a national network of depots, relief centres and vehicles. A relief request goes in; the agents refresh hazards, find stock, plan a route that avoids danger zones, dispatch the nearest vehicle, and notify the people involved. Every decision is written to a live, explainable log, and the map shows the reasoning (the rejected route and the safe detour) rather than just the result.

Design principle: **deterministic code does geometry, maths and database work; Gemini does reasoning, prioritisation and explanation.** Hazard intersection is a geospatial check, not a prompt. The LLM never gets the chance to hallucinate a route.

## How it maps to the challenge

> *"Develop an AI-powered emergency response and supply chain platform that coordinates essential supply distribution during disasters. The system should monitor weather conditions and vehicle locations, identify available supplies, determine safe delivery routes, and autonomously coordinate relief orders and deliveries through a collaborative network of specialised AI agents."*

| Requirement | How Raahat Swarm delivers it |
| :--- | :--- |
| Monitor weather conditions | **DRISHTI** pulls live weather for 50 monitoring points across India in one batched Open-Meteo request, scores risk, creates flood and cyclone hazard polygons, and renders a national rain-risk surface |
| Monitor vehicle locations | 30 vehicles tracked in Postgres and streamed to the map over Supabase Realtime; simulated movement along real road routes, plus a `/driver` page that streams real browser GPS |
| Identify available supplies | **BHANDAR** queries stock across 14 depots, filters by sufficient quantity, ranks by distance, and logs inter-region transfers when local stock runs out |
| Determine safe delivery routes | **MARG** requests road alternatives from OSRM and rejects any route that intersects an active hazard; the rejected and chosen routes are both drawn on the map |
| Autonomously coordinate orders and deliveries | **SARATHI** runs the mission with Gemini function calling, handles priority queues and fallbacks, and **DOOT** claims vehicles and stock atomically and sends alerts |
| Collaborative network of specialised agents | Five agents with distinct responsibilities, a shared database, and a single orchestrator, with every hand-off visible in the log |

## Try it in 60 seconds

No login or setup needed. An anonymous session is created automatically, and your actions never disturb other visitors.

1. Open the **[live dashboard](https://YOUR-APP.vercel.app)**.
2. Click **CONTINUE** on the brand screen and watch the five agents introduce themselves.
3. Pick a scenario and click **RUN DEMO SCENARIO**:

   | Scenario | What happens |
   | :--- | :--- |
   | **Assam Floods** (Brahmaputra, Nalbari) | A flood zone cuts the main corridor; MARG rejects the direct route and finds a safe detour |
   | **Kerala Floods** (Kochi, Alappuzha) | Coastal flooding forces depot and route re-selection |
   | **Odisha Cyclone** (sample track) | A cyclone cone over the Bay of Bengal coast is treated as a no-go area |

4. Watch the **05 SWARM LOG** at the bottom as each agent reports, turn on **Show routing reasoning** in the right rail, and follow the vehicle along the safe route. The **Impact** tiles update as deliveries complete.
5. *(Optional)* Under **03 TELEGRAM**, press **Open in Telegram** or scan the QR code, tap Start, and run another request: DOOT messages your phone with the assignment, a location pin, and Accept / Delivered buttons. You can also send `/request` to [`@RaahatSwarmBot`](https://t.me/RaahatSwarmBot) to trigger the swarm from Telegram alone. If you skip Telegram, every message still appears in the in-app **Alerts** feed.

Prefer to explore on your own? Use **Inject Hazard** and **New Relief Request** in the left rail, or switch to **Table view** for a keyboard-accessible list of vehicles, hazards and deliveries.

## Meet the swarm

| Agent | Devanagari | Meaning | Role | What it does |
| :--- | :--- | :--- | :--- | :--- |
| **DRISHTI** | दृष्टि | Vision | Monitor | Fetches weather for 50 points in one batched call, caches it server-side, creates flood and cyclone hazard polygons, supports manual hazard injection for demos |
| **BHANDAR** | भंडार | Storehouse | Inventory | Filters depots by sufficient stock, ranks by distance, prefers depots within a configurable radius (default 400 km), and logs cross-region transfers |
| **MARG** | मार्ग | Path | Routing | Gets alternatives from OSRM, rejects routes crossing hazards with `turf.booleanIntersects`, stores every candidate with its reason for rejection |
| **DOOT** | दूत | Messenger | Dispatch | Atomically claims the nearest idle vehicle and decrements stock, creates the delivery, and notifies via Telegram and the in-app feed |
| **SARATHI** | सारथी | Charioteer | Orchestrator | Uses Gemini function calling to choose the next agent, processes the queue by priority, retries, falls back across depots, and escalates when nothing is feasible |

## How one mission works

```mermaid
sequenceDiagram
  autonumber
  actor R as Requester
  participant S as SARATHI
  participant D as DRISHTI
  participant B as BHANDAR
  participant M as MARG
  participant T as DOOT
  participant DB as Supabase

  R->>S: Relief request (dashboard or Telegram)
  S->>D: Refresh weather and hazards
  D->>DB: Write weather points and hazards
  S->>B: Rank depots for item and quantity
  B->>DB: Read inventory
  B-->>S: Ranked candidate depots
  loop Each candidate until one works
    S->>M: Plan route (vehicle, depot, relief centre)
    M-->>S: Safe route, or none
  end
  S->>T: Dispatch with the chosen route
  T->>DB: Atomically claim vehicle and stock
  T-->>R: Telegram alert and in-app notification
  DB-->>R: Realtime updates to map and agent log
```

If every route from every candidate depot is blocked, SARATHI logs a **critical** event and escalates instead of failing silently.

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    UI["Web dashboard (Next.js)"]
    TG["Telegram bot"]
    DRV["/driver GPS page"]
  end

  subgraph Swarm["Agent swarm (server-side)"]
    S["SARATHI - orchestrator"]
    D["DRISHTI - monitor"]
    B["BHANDAR - inventory"]
    M["MARG - routing"]
    T["DOOT - dispatch"]
  end

  GEM["Google Gemini API"]
  OM["Open-Meteo"]
  OSRM["OSRM"]
  DB[("Supabase Postgres + Realtime")]

  UI --> S
  TG --> S
  DRV --> DB
  S --> D
  S --> B
  S --> M
  S --> T
  S -. "function calling" .-> GEM
  D --> OM
  M --> OSRM
  D --> DB
  B --> DB
  M --> DB
  T --> DB
  T --> TG
  DB -- "Realtime" --> UI
```

**Resilience by design.** Every external dependency has a fallback, so a mission always completes:

| If this fails | The swarm does this |
| :--- | :--- |
| Gemini rate limit or error | Retry once, switch to the fallback model, then run the deterministic pipeline; the log tags the line as rule-based |
| Invalid or blocked LLM output | Rejected by schema validation; deterministic default is used |
| Open-Meteo unreachable | Last cached weather is used and a warning is logged |
| OSRM unreachable | Cached regional fallback route is used |
| Telegram not linked or failing | Notification is still written to the in-app feed; dispatch continues |
| Realtime channel down | The client falls back to polling until the mission finishes |

## Key features

**Command-center experience**
- National map with a custom-styled basemap: prominent water bodies and coastlines, major rivers, state boundaries, and dimmed surroundings so India is the focus
- Dense network: 14 depots, 60 relief centres and 30 vehicles across 12+ states, clustered at national zoom and expanded as you zoom in
- National rain-risk surface from 50 weather points, flood hazards with diagonal hatch, and cyclone cones with a cross-hatch and track line
- **Routing reasoning view:** rejected routes as dashed red lines with an X where they hit the hazard, the chosen route solid, plus a plain-language summary
- Live **Impact** tiles: kits delivered, people served (estimate), average response time, hazards avoided, reroutes
- Request queue with **Critical / High / Normal** priority and SLA timers in simulated time (60 / 120 / 240 minutes)
- Light and dark themes (light by default), a cinematic brand and agent introduction sequence, and a swarm log grouped by mission with expandable reasoning

**Multi-channel**
- Telegram: one-tap account linking from the dashboard, dispatch alerts with a location pin and inline Accept / Delivered buttons, and a guided `/request` flow
- `/driver` page streaming real browser GPS for a vehicle

**Safe for public use**
- Anonymous per-visitor sessions with scoped data and a session-scoped **Reset Demo**
- Atomic vehicle claim and stock decrement so concurrent requests never double-book

## Engineering quality

| Area | What was done |
| :--- | :--- |
| **Problem alignment** | Every sentence of the challenge maps to a named agent and a visible UI element (see the table above) |
| **Code quality** | TypeScript strict mode; small single-purpose modules; one typed definition of the agents reused across UI, logs and docs; one provider-agnostic LLM wrapper (`lib/llm.ts`); environment validated with zod at startup; seed data generated from a single source of truth so the database seed and the offline fallback cannot drift |
| **Security** | All secrets server-side only; Row Level Security on every table with public read on display tables and writes only through the service role; zod validation on every API input and LLM output; Telegram webhook secret verification; per-IP and per-session rate limits; LLM output is never used in SQL or as an identifier; security headers configured |
| **Efficiency** | One batched weather request for 50 points, cached server-side for 10-15 minutes; OSRM response caching; LLM explanation caching plus a per-session call budget; clustered, memoised map layers; Realtime payloads applied incrementally instead of refetching |
| **Testing** | Vitest suites covering geometry helpers, inventory ranking, schemas, session scoping, the orchestrator (success, depot fallback, all-routes-blocked escalation, invalid LLM output), concurrency and priority handling, KPI calculations, and the Telegram webhook (secret rejection, link flow, rate limits). Run with `npm test` |
| **Accessibility** | Semantic landmarks and real buttons; labelled inputs; visible focus rings; text contrast of at least 4.5:1 in both themes; status never conveyed by colour alone (icons and text accompany every colour); `aria-live` agent log and alerts feed; keyboard-accessible table view as an alternative to the map; `prefers-reduced-motion` respected across animation and the intro; responsive down to 360 px |

## Tech stack

| Layer | Technology |
| :--- | :--- |
| App | Next.js (App Router), React, TypeScript (strict), Tailwind CSS |
| Data and realtime | Supabase (Postgres, Realtime, RLS, RPC for atomic operations) |
| AI | Google Gemini API (`@google/genai`): function calling for orchestration, structured JSON output, short reasoning lines |
| Mapping | MapLibre GL via `react-map-gl`, deck.gl overlay, supercluster, `@turf/turf` |
| External data | Open-Meteo (weather), OSRM (routing), Natural Earth (rivers), DataMeet (boundaries) |
| Messaging | Telegram Bot API |
| Quality | Vitest, Testing Library, zod |
| Hosting | Vercel |
| Built with | Antigravity, driven by a phased master prompt with checkpoints (see [docs/PROMPT_STRATEGY.md](docs/PROMPT_STRATEGY.md)) |

## Setup

### Prerequisites
- Node.js 20 or later
- A [Supabase](https://supabase.com) project
- A Gemini API key from [Google AI Studio](https://aistudio.google.com)
- A Telegram bot token from `@BotFather` (optional; the app works without it)

### 1. Install

```bash
git clone https://github.com/YOUR-USERNAME/raahat-swarm.git
cd raahat-swarm
npm install
cp .env.example .env.local
```

### 2. Configure environment variables

| Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon key (read-only via RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | All writes |
| `GEMINI_API_KEY` | **server only** | Google Gemini API |
| `GEMINI_MODEL` | server | Primary model (fast, tool-calling capable) |
| `GEMINI_FALLBACK_MODEL` | server | Lighter fallback model |
| `TELEGRAM_BOT_TOKEN` | **server only** | Telegram Bot API |
| `TELEGRAM_WEBHOOK_SECRET` | **server only** | Verifies webhook calls come from Telegram |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | public | Builds the `t.me` deep link, without the `@` |
| `SIM_TIME_COMPRESSION` | server | Simulation speed-up factor (default `12`) |

Generate a webhook secret with `openssl rand -hex 32`. Never commit `.env.local`.

### 3. Set up the database

In the Supabase **SQL Editor**, run these in order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_part2_schema.sql`
3. `supabase/seed.sql`

Or run `npm run seed:apply` after the migrations (idempotent, uses the service role key). Confirm that Realtime is enabled for `vehicles`, `hazards`, `deliveries`, `agent_events` and `notifications`.

### 4. Run locally

```bash
npm run dev      # http://localhost:3000
npm test         # run the test suite
```

### 5. Deploy to Vercel

1. Import the repository and add every environment variable above for **Production**.
2. Make sure **Deployment Protection** does not apply to the production domain, so visitors do not hit a login wall.
3. Redeploy (environment variables only apply to new deployments).
4. Register the Telegram webhook once, using the production URL:

```bash
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://YOUR-APP.vercel.app/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>"
```

5. Verify with `getWebhookInfo`, then open **Menu > System check** in the app to confirm the database, Gemini, weather and routing checks pass.

## API reference

Public, unauthenticated endpoints are protected by per-IP and per-session rate limits and strict zod validation.

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/orchestrate` | POST | Runs SARATHI for a relief request |
| `/api/requests` | POST | Creates a relief request |
| `/api/hazards/refresh` | POST | DRISHTI weather refresh |
| `/api/hazards/inject` | POST | Injects a manual flood or cyclone hazard |
| `/api/sim/tick` | POST | Advances en-route vehicles along their routes |
| `/api/demo/run` | POST | Runs a scripted scenario |
| `/api/demo/reset` | POST | Resets the current session's data |
| `/api/telegram/link` | POST | Creates a one-time deep link token |
| `/api/telegram/webhook` | POST | Telegram updates (secret header required) |
| `/api/health` | GET | Boolean system checks, no secret values |

## Project structure

```
src/
  app/            Next.js routes, API handlers, /driver page
  agents/         drishti.ts  bhandar.ts  marg.ts  doot.ts  sarathi.ts
  lib/            llm.ts (Gemini wrapper)  notifier.ts  telegram.ts  geo.ts
                  logger.ts  schemas.ts  env.ts  session.ts  supabase-*.ts
  data/           seed-data.ts (single source of truth for seed + offline fallback)
  components/     map/  panels/  agent-log/  notification-feed/  intro/  ui/
  tests/
public/data/      india-boundary.geojson  india-states.geojson  india-rivers.geojson
supabase/         migrations/  seed.sql
docs/             PROMPT_STRATEGY.md  SUBMISSION.md  screenshots/
```

## Real vs simulated

| Component | Status |
| :--- | :--- |
| Weather telemetry (50 points) | **Real**, live from Open-Meteo |
| Road routing | **Real**, OSRM road network |
| Hazard avoidance geometry | **Real**, computed with `@turf/turf` |
| Agent reasoning and orchestration | **Real**, Google Gemini (with deterministic fallback) |
| Database, realtime sync, atomic dispatch | **Real**, Supabase |
| Telegram alerts and inbound requests | **Real** |
| Browser GPS on `/driver` | **Real** |
| Depots, relief centres, fleet, inventory | **Simulated** sample data |
| Vehicle progress along routes | **Simulated** (`/api/sim/tick`, time compression 12x) |
| SLA timers | Simulated minutes |
| People-served figure | **Estimate** (4 persons per kit) |
| Flood and cyclone scenarios | **Simulated** injections; the Odisha cyclone track is a sample, not a live feed |

## Data sources and licenses

- **India outer boundary and state/UT boundaries:** [DataMeet Community Maps of India](https://github.com/datameet/maps) (`Country/india-soi.geojson` and `website/docs/data/geojson/states.geojson`, Survey of India depiction including Jammu & Kashmir, Ladakh and Arunachal Pradesh), MIT License (Copyright DataMeet India community), simplified into `public/data/india-boundary.geojson` and `public/data/india-states.geojson`.
- **Rivers and lake centerlines:** [Natural Earth 1:10m](https://github.com/nvkelso/natural-earth-vector) (`ne_10m_rivers_lake_centerlines`), public domain, clipped and simplified into `public/data/india-rivers.geojson`.
- **Basemap:** CARTO vector styles, restyled in code for the Cartographic Light and Monsoon Ink Dark themes. Map data (c) OpenStreetMap contributors, (c) CARTO.
- **Weather:** [Open-Meteo.com](https://open-meteo.com/) batched forecast API.
- **Routing:** [OSRM public demo server](https://router.project-osrm.org/) with response caching and regional fallback routes.

All facility names, inventory counts, vehicle data and scenario tracks are **sample data** created for demonstration. They do not represent live operational feeds of any government or defence agency, and no real organisation's facilities are depicted.

## Known limitations and roadmap

**Limitations**
- Telegram needs mobile data. A production system would add SMS or USSD for responders in low-connectivity areas.
- The OSRM public server has usage limits; cached fallback routes cover outages but are only prepared for demo scenarios.
- Vehicles, depots and inventory are seeded, and movement is simulated.
- Free-tier LLM quotas are limited, so explanations fall back to rule-based text under heavy load. Dispatch itself never depends on the LLM.

**Roadmap**
- Integrate real fleet telematics and warehouse management systems
- Role-based access for coordinators, drivers and relief-centre staff
- Official hazard feeds (flood gauges, cyclone advisories) alongside model-based weather
- Offline-first driver app and SMS / USSD fallback
- Demand forecasting and pre-positioning of stock before a predicted event
- Mission replay with a timeline scrubber

---

<div align="center">

Built solo by **Gowtham S** for **PromptWars x NIAT_SVYASA**

</div>
