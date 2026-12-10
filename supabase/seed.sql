-- RAAHAT SWARM: Seed Data for 3 Flood-Prone Regional Clusters in India
-- Assam (Guwahati), Kerala (Kochi), Tamil Nadu (Chennai)
-- 3 warehouses, 6 relief centers, 6 vehicles, realistic inventory

-- Clean existing seed data if re-running
TRUNCATE TABLE deliveries, relief_requests, agent_events, notifications, hazards, inventory, vehicles, relief_centers, warehouses CASCADE;

-- Warehouses (1 per region)
INSERT INTO warehouses (id, name, region, lat, lng) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Guwahati Central Depot', 'assam', 26.1445, 91.7362),
  ('11111111-1111-4111-8111-111111111102', 'Kochi Port Logistics Hub', 'kerala', 9.9312, 76.2673),
  ('11111111-1111-4111-8111-111111111103', 'Chennai Red Hills Depot', 'tamil_nadu', 13.1912, 80.1844);

-- Inventory (water_kits, food_packs, medical_kits, blankets)
INSERT INTO inventory (warehouse_id, item, qty) VALUES
  -- Assam
  ('11111111-1111-4111-8111-111111111101', 'water_kits', 1200),
  ('11111111-1111-4111-8111-111111111101', 'food_packs', 900),
  ('11111111-1111-4111-8111-111111111101', 'medical_kits', 450),
  ('11111111-1111-4111-8111-111111111101', 'blankets', 600),
  -- Kerala
  ('11111111-1111-4111-8111-111111111102', 'water_kits', 1000),
  ('11111111-1111-4111-8111-111111111102', 'food_packs', 1100),
  ('11111111-1111-4111-8111-111111111102', 'medical_kits', 500),
  ('11111111-1111-4111-8111-111111111102', 'blankets', 400),
  -- Tamil Nadu
  ('11111111-1111-4111-8111-111111111103', 'water_kits', 1500),
  ('11111111-1111-4111-8111-111111111103', 'food_packs', 800),
  ('11111111-1111-4111-8111-111111111103', 'medical_kits', 600),
  ('11111111-1111-4111-8111-111111111103', 'blankets', 750);

-- Relief Centers (2 per region = 6 total)
INSERT INTO relief_centers (id, name, region, lat, lng, population_affected) VALUES
  -- Assam
  ('22222222-2222-4222-8222-222222222201', 'Nalbari Flood Camp', 'assam', 26.4457, 91.4414, 1850),
  ('22222222-2222-4222-8222-222222222202', 'Morigaon Relief Shelter', 'assam', 26.2528, 92.3408, 2400),
  -- Kerala
  ('22222222-2222-4222-8222-222222222203', 'Aluva Riverside Camp', 'kerala', 10.1004, 76.3570, 1600),
  ('22222222-2222-4222-8222-222222222204', 'Kuttanad Relief Center', 'kerala', 9.4500, 76.4333, 2100),
  -- Tamil Nadu
  ('22222222-2222-4222-8222-222222222205', 'Tambaram Shelter Hub', 'tamil_nadu', 12.9249, 80.1000, 1950),
  ('22222222-2222-4222-8222-222222222206', 'Cuddalore Coastal Camp', 'tamil_nadu', 11.7480, 79.7714, 2700);

-- Vehicles (2 per region = 6 total)
INSERT INTO vehicles (id, callsign, region, lat, lng, status, capacity) VALUES
  -- Assam
  ('33333333-3333-4333-8333-333333333301', 'ASM-01', 'assam', 26.1580, 91.7050, 'idle', 500),
  ('33333333-3333-4333-8333-333333333302', 'ASM-02', 'assam', 26.1320, 91.7890, 'idle', 800),
  -- Kerala
  ('33333333-3333-4333-8333-333333333303', 'KER-01', 'kerala', 9.9650, 76.2900, 'idle', 600),
  ('33333333-3333-4333-8333-333333333304', 'KER-02', 'kerala', 9.9100, 76.2500, 'idle', 750),
  -- Tamil Nadu
  ('33333333-3333-4333-8333-333333333305', 'TN-01', 'tamil_nadu', 13.1400, 80.2100, 'idle', 650),
  ('33333333-3333-4333-8333-333333333306', 'TN-02', 'tamil_nadu', 13.0827, 80.2707, 'idle', 900);
