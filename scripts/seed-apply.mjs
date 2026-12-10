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

const data = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "src", "data", "national-seed.json"),
    "utf8"
  )
);

async function main() {
  const { error: wErr } = await supabase
    .from("warehouses")
    .upsert(data.warehouses, { onConflict: "id" });
  if (wErr) throw wErr;

  const { error: iErr } = await supabase
    .from("inventory")
    .upsert(data.inventory, { onConflict: "warehouse_id,item" });
  if (iErr) throw iErr;

  const { error: cErr } = await supabase
    .from("relief_centers")
    .upsert(data.relief_centers, { onConflict: "id" });
  if (cErr) throw cErr;

  const { error: vErr } = await supabase
    .from("vehicles")
    .upsert(data.vehicles, { onConflict: "id" });
  if (vErr) throw vErr;

  console.log(
    `Seed applied idempotently: ${data.warehouses.length} depots, ${data.inventory.length} inventory rows, ${data.relief_centers.length} centers, ${data.vehicles.length} vehicles.`
  );
}

main().catch((err) => {
  console.error("Seed apply failed:", err);
  process.exit(1);
});
