-- RAAHAT SWARM Part 2 Schema Migration
-- Adds national state/region support, weather_points, route_candidates,
-- SLA fields, and atomic vehicle/inventory concurrency RPCs.

-- 1. Drop narrow 3-region CHECK constraints and add state + bearing columns
ALTER TABLE warehouses DROP CONSTRAINT IF EXISTS warehouses_region_check;
ALTER TABLE relief_centers DROP CONSTRAINT IF EXISTS relief_centers_region_check;
ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS vehicles_region_check;
ALTER TABLE hazards DROP CONSTRAINT IF EXISTS hazards_region_check;

ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'Assam';
ALTER TABLE relief_centers ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'Assam';
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'Assam';
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS bearing DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE hazards ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'Assam';

-- 2. Delivery route candidates for "Why This Route"
ALTER TABLE deliveries ADD COLUMN IF NOT EXISTS route_candidates JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 3. Relief requests SLA tracking
ALTER TABLE relief_requests ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE relief_requests ADD COLUMN IF NOT EXISTS sla_minutes INTEGER NOT NULL DEFAULT 240;

-- 4. National 50-point weather_points cache table
CREATE TABLE IF NOT EXISTS weather_points (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  region TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  precipitation DOUBLE PRECISION NOT NULL DEFAULT 0,
  wind_speed DOUBLE PRECISION NOT NULL DEFAULT 0,
  risk_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE weather_points ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read weather_points" ON weather_points;
CREATE POLICY "Public read weather_points" ON weather_points FOR SELECT USING (true);

-- 5. Atomic vehicle claim RPC (prevents double-booking under concurrent requests)
CREATE OR REPLACE FUNCTION claim_idle_vehicle(
  p_session_id UUID,
  p_min_capacity INTEGER,
  p_target_lat DOUBLE PRECISION,
  p_target_lng DOUBLE PRECISION
)
RETURNS SETOF vehicles
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  UPDATE vehicles
  SET status = 'en_route',
      session_id = p_session_id,
      updated_at = now()
  WHERE id = (
    SELECT id
    FROM vehicles
    WHERE status = 'idle'
      AND capacity >= p_min_capacity
    ORDER BY ((lat - p_target_lat) * (lat - p_target_lat) + (lng - p_target_lng) * (lng - p_target_lng)) ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED
  )
  RETURNING *;
END;
$$;

-- 6. Atomic inventory decrement RPC (fails cleanly if insufficient stock)
CREATE OR REPLACE FUNCTION decrement_inventory(
  p_warehouse_id UUID,
  p_item TEXT,
  p_qty INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_remaining INTEGER;
BEGIN
  UPDATE inventory
  SET qty = qty - p_qty,
      updated_at = now()
  WHERE warehouse_id = p_warehouse_id
    AND item = p_item
    AND qty >= p_qty
  RETURNING qty INTO v_remaining;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient stock for item % at warehouse %', p_item, p_warehouse_id;
  END IF;

  RETURN v_remaining;
END;
$$;
