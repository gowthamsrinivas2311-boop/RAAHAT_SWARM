"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import type {
  WarehousePoint,
  ReliefCenterPoint,
  VehiclePoint,
} from "./RaahatMap";

const RaahatMap = dynamic(() => import("./RaahatMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[#07090c] flex items-center justify-center text-xs font-mono text-[#8b98a9]">
      INITIALIZING GEOSPATIAL COMMAND LAYER...
    </div>
  ),
});

export default function MapShell() {
  const [warehouses, setWarehouses] = useState<WarehousePoint[]>([]);
  const [centers, setCenters] = useState<ReliefCenterPoint[]>([]);
  const [vehicles, setVehicles] = useState<VehiclePoint[]>([]);

  useEffect(() => {
    let active = true;
    async function loadBaseData() {
      try {
        const supabase = getSupabaseBrowserClient();
        const [wRes, cRes, vRes] = await Promise.all([
          supabase.from("warehouses").select("id, name, region, lat, lng"),
          supabase
            .from("relief_centers")
            .select("id, name, region, lat, lng, population_affected"),
          supabase
            .from("vehicles")
            .select("id, callsign, region, lat, lng, status, capacity"),
        ]);
        if (!active) return;
        if (wRes.data) setWarehouses(wRes.data);
        if (cRes.data) setCenters(cRes.data);
        if (vRes.data) setVehicles(vRes.data);
      } catch (err) {
        console.error("[MapShell] failed to load base data:", err);
      }
    }
    loadBaseData();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#07090c]">
      {/* Top Bar */}
      <header className="absolute top-0 left-0 right-0 z-20 h-12 bg-[#0d1117]/95 border-b border-[#1f2a37] px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm font-mono font-bold tracking-widest text-[#22d3ee]">
            RAAHAT SWARM
          </span>
          <span className="hidden sm:inline text-xs text-[#8b98a9]">
            A swarm of AI agents that gets relief where it&apos;s needed, by
            the safest route.
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-[#8b98a9]">
            WAREHOUSES: <strong className="text-[#22d3ee]">{warehouses.length}</strong>
          </span>
          <span className="text-[#8b98a9]">
            CENTERS: <strong className="text-[#fbbf24]">{centers.length}</strong>
          </span>
          <span className="text-[#8b98a9]">
            FLEET: <strong className="text-[#34d399]">{vehicles.length}</strong>
          </span>
        </div>
      </header>

      {/* Fullscreen Map */}
      <main className="w-full h-full">
        <RaahatMap
          warehouses={warehouses}
          centers={centers}
          vehicles={vehicles}
        />
      </main>
    </div>
  );
}
