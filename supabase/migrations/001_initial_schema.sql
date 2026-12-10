-- RAAHAT SWARM: Initial Schema, RLS, and Realtime
-- 10 tables: warehouses, inventory, vehicles, relief_centers, relief_requests,
-- hazards, deliveries, agent_events, notifications, telegram_links

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Warehouses
CREATE TABLE IF NOT EXISTS warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  region TEXT NOT NULL CHECK (region IN ('assam', 'kerala', 'tamil_nadu')),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Inventory
CREATE TABLE IF NOT EXISTS inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  item TEXT NOT NULL CHECK (item IN ('water_kits', 'food_packs', 'medical_kits', 'blankets')),
  qty INTEGER NOT NULL CHECK (qty >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (warehouse_id, item)
);

-- 3. Vehicles
CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  callsign TEXT NOT NULL UNIQUE,
  region TEXT NOT NULL CHECK (region IN ('assam', 'kerala', 'tamil_nadu')),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'en_route', 'delivered', 'offline')),
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  session_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Relief Centers
CREATE TABLE IF NOT EXISTS relief_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  region TEXT NOT NULL CHECK (region IN ('assam', 'kerala', 'tamil_nadu')),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  population_affected INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Relief Requests (session-scoped)
CREATE TABLE IF NOT EXISTS relief_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  center_id UUID NOT NULL REFERENCES relief_centers(id) ON DELETE CASCADE,
  item TEXT NOT NULL CHECK (item IN ('water_kits', 'food_packs', 'medical_kits', 'blankets')),
  qty INTEGER NOT NULL CHECK (qty > 0),
  priority INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'planning', 'dispatched', 'delivered', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Hazards (session_id nullable for shared weather hazards)
CREATE TABLE IF NOT EXISTS hazards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID,
  region TEXT NOT NULL CHECK (region IN ('assam', 'kerala', 'tamil_nadu')),
  type TEXT NOT NULL DEFAULT 'flood',
  severity INTEGER NOT NULL DEFAULT 2 CHECK (severity BETWEEN 1 AND 3),
  geojson JSONB NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('weather', 'manual')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Deliveries (session-scoped)
CREATE TABLE IF NOT EXISTS deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  request_id UUID NOT NULL REFERENCES relief_requests(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  route JSONB NOT NULL,
  eta_min DOUBLE PRECISION NOT NULL,
  progress DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'en_route' CHECK (status IN ('en_route', 'delivered', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- 8. Agent Events (session-scoped)
CREATE TABLE IF NOT EXISTS agent_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  agent TEXT NOT NULL CHECK (agent IN ('DRISHTI', 'BHANDAR', 'MARG', 'DOOT', 'SARATHI')),
  level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'critical')),
  message TEXT NOT NULL,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. Notifications (session-scoped)
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL,
  recipient_label TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('telegram', 'preview')),
  body TEXT NOT NULL,
  location JSONB,
  status TEXT NOT NULL CHECK (status IN ('delivered', 'preview_only', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Telegram Links (server-only, never public SELECT)
CREATE TABLE IF NOT EXISTS telegram_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  session_id UUID NOT NULL,
  chat_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

-- Indexes for session-scoped queries
CREATE INDEX IF NOT EXISTS idx_relief_requests_session ON relief_requests(session_id);
CREATE INDEX IF NOT EXISTS idx_hazards_session_active ON hazards(session_id, active);
CREATE INDEX IF NOT EXISTS idx_deliveries_session ON deliveries(session_id);
CREATE INDEX IF NOT EXISTS idx_agent_events_session_created ON agent_events(session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_session_created ON notifications(session_id, created_at);

-- Enable Row Level Security on ALL tables
ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE relief_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE relief_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE hazards ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_links ENABLE ROW LEVEL SECURITY;

-- Public SELECT policies on display tables only (never telegram_links)
CREATE POLICY "Public read warehouses" ON warehouses FOR SELECT USING (true);
CREATE POLICY "Public read inventory" ON inventory FOR SELECT USING (true);
CREATE POLICY "Public read vehicles" ON vehicles FOR SELECT USING (true);
CREATE POLICY "Public read relief_centers" ON relief_centers FOR SELECT USING (true);
CREATE POLICY "Public read relief_requests" ON relief_requests FOR SELECT USING (true);
CREATE POLICY "Public read hazards" ON hazards FOR SELECT USING (true);
CREATE POLICY "Public read deliveries" ON deliveries FOR SELECT USING (true);
CREATE POLICY "Public read agent_events" ON agent_events FOR SELECT USING (true);
CREATE POLICY "Public read notifications" ON notifications FOR SELECT USING (true);

-- Enable Realtime on live operational tables
ALTER PUBLICATION supabase_realtime ADD TABLE vehicles;
ALTER PUBLICATION supabase_realtime ADD TABLE hazards;
ALTER PUBLICATION supabase_realtime ADD TABLE deliveries;
ALTER PUBLICATION supabase_realtime ADD TABLE agent_events;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
