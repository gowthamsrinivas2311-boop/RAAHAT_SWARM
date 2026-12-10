import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const [k, ...v] = line.split("=");
    if (k && v.length) process.env[k.trim()] = v.join("=").trim();
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  const warehouses = [
    { id: "11111111-1111-4111-8111-111111111101", name: "Guwahati Central Depot", region: "assam", lat: 26.1445, lng: 91.7362 },
    { id: "11111111-1111-4111-8111-111111111102", name: "Kochi Port Logistics Hub", region: "kerala", lat: 9.9312, lng: 76.2673 },
    { id: "11111111-1111-4111-8111-111111111103", name: "Chennai Red Hills Depot", region: "tamil_nadu", lat: 13.1912, lng: 80.1844 },
  ];
  const { error: wErr } = await supabase.from("warehouses").upsert(warehouses, { onConflict: "id" });
  if (wErr) throw wErr;

  const centers = [
    { id: "22222222-2222-4222-8222-222222222201", name: "Nalbari Flood Camp", region: "assam", lat: 26.4457, lng: 91.4414, population_affected: 1850 },
    { id: "22222222-2222-4222-8222-222222222202", name: "Morigaon Relief Shelter", region: "assam", lat: 26.2528, lng: 92.3408, population_affected: 2400 },
    { id: "22222222-2222-4222-8222-222222222203", name: "Aluva Riverside Camp", region: "kerala", lat: 10.1004, lng: 76.357, population_affected: 1600 },
    { id: "22222222-2222-4222-8222-222222222204", name: "Kuttanad Relief Center", region: "kerala", lat: 9.45, lng: 76.4333, population_affected: 2100 },
    { id: "22222222-2222-4222-8222-222222222205", name: "Tambaram Shelter Hub", region: "tamil_nadu", lat: 12.9249, lng: 80.1, population_affected: 1950 },
    { id: "22222222-2222-4222-8222-222222222206", name: "Cuddalore Coastal Camp", region: "tamil_nadu", lat: 11.748, lng: 79.7714, population_affected: 2700 },
  ];
  const { error: cErr } = await supabase.from("relief_centers").upsert(centers, { onConflict: "id" });
  if (cErr) throw cErr;

  const vehicles = [
    { id: "33333333-3333-4333-8333-333333333301", callsign: "ASM-01", region: "assam", lat: 26.158, lng: 91.705, status: "idle", capacity: 500 },
    { id: "33333333-3333-4333-8333-333333333302", callsign: "ASM-02", region: "assam", lat: 26.132, lng: 91.789, status: "idle", capacity: 800 },
    { id: "33333333-3333-4333-8333-333333333303", callsign: "KER-01", region: "kerala", lat: 9.965, lng: 76.29, status: "idle", capacity: 600 },
    { id: "33333333-3333-4333-8333-333333333304", callsign: "KER-02", region: "kerala", lat: 9.91, lng: 76.25, status: "idle", capacity: 750 },
    { id: "33333333-3333-4333-8333-333333333305", callsign: "TN-01", region: "tamil_nadu", lat: 13.14, lng: 80.21, status: "idle", capacity: 650 },
    { id: "33333333-3333-4333-8333-333333333306", callsign: "TN-02", region: "tamil_nadu", lat: 13.0827, lng: 80.2707, status: "idle", capacity: 900 },
  ];
  const { error: vErr } = await supabase.from("vehicles").upsert(vehicles, { onConflict: "id" });
  if (vErr) throw vErr;

  console.log("Seed applied successfully (warehouses, relief_centers, vehicles).");
}

main().catch((err) => {
  console.error("Seed apply failed:", err);
  process.exit(1);
});
