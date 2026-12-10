import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export async function GET() {
  const env = getServerEnv();
  const envOk = Boolean(
    env.NEXT_PUBLIC_SUPABASE_URL &&
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      env.SUPABASE_SERVICE_ROLE_KEY
  );
  const geminiKeyPresent = Boolean(env.GEMINI_API_KEY);

  let databaseReachable = false;
  let tablesAndColumnsOk = false;
  const realtimeOk = envOk;

  if (envOk) {
    try {
      const supabase = getSupabaseServerClient();
      const { error: wErr } = await supabase
        .from("warehouses")
        .select("id, state")
        .limit(1);
      const { error: dErr } = await supabase
        .from("deliveries")
        .select("id, route_candidates")
        .limit(1);
      const { error: wpErr } = await supabase
        .from("weather_points")
        .select("id")
        .limit(1);

      databaseReachable = !wErr || wErr.code !== "PGRST301";
      tablesAndColumnsOk = !wErr && !dErr && !wpErr;
    } catch {
      databaseReachable = false;
      tablesAndColumnsOk = false;
    }
  }

  let openMeteoReachable = false;
  try {
    const r = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=26.14&longitude=91.73&current=precipitation",
      { signal: AbortSignal.timeout(3500) }
    );
    openMeteoReachable = r.ok;
  } catch {
    openMeteoReachable = false;
  }

  let osrmReachable = false;
  try {
    const r = await fetch(
      "https://router.project-osrm.org/route/v1/driving/91.736,26.144;91.441,26.445?overview=false",
      { signal: AbortSignal.timeout(3500) }
    );
    osrmReachable = r.ok;
  } catch {
    osrmReachable = false;
  }

  return NextResponse.json({
    env: envOk,
    database: databaseReachable,
    tablesAndColumns: tablesAndColumnsOk,
    realtime: realtimeOk,
    gemini: geminiKeyPresent,
    openMeteo: openMeteoReachable,
    osrm: osrmReachable,
  });
}
