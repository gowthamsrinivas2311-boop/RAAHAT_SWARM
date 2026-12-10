"use client";

import React, { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

interface VehicleOption {
  id: string;
  callsign: string;
  region: string;
  status: string;
}

export default function DriverPage() {
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [tracking, setTracking] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [statusMsg, setStatusMsg] = useState("Select a vehicle to begin.");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase
      .from("vehicles")
      .select("id, callsign, region, status")
      .then(({ data }) => {
        if (data && data.length > 0) {
          setVehicles(data);
          setVehicleId(data[0].id);
        }
      });
  }, []);

  useEffect(() => {
    if (!tracking || !vehicleId) return;
    if (!("geolocation" in navigator)) {
      setStatusMsg("Geolocation is not supported by this browser.");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });
        setStatusMsg("Transmitting live GPS telemetry...");
        fetch("/api/driver/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vehicleId, lat, lng }),
        }).catch(() => {});
      },
      (err) => {
        setStatusMsg(`GPS Error: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [tracking, vehicleId]);

  return (
    <main className="min-h-screen bg-[#07090c] text-[#e6edf3] p-6 flex items-center justify-center font-mono">
      <div className="max-w-md w-full border border-[#1f2a37] bg-[#0d1117] p-5 space-y-4">
        <div className="text-xs uppercase tracking-widest text-[#22d3ee]">
          RAAHAT SWARM // DRIVER TELEMETRY
        </div>
        <h1 className="text-lg font-bold font-sans">Live GPS Uplink</h1>

        <label className="block text-xs space-y-1">
          <span className="text-[#8b98a9]">Assigned Vehicle</span>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            disabled={tracking}
            className="w-full bg-[#07090c] border border-[#1f2a37] px-2.5 py-2 text-xs"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.callsign} ({v.region}) — {v.status}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => setTracking((t) => !t)}
          className={`w-full py-2.5 text-xs uppercase font-bold tracking-wider border ${
            tracking
              ? "border-[#ef4444] text-[#ef4444] bg-[#ef4444]/10"
              : "border-[#22d3ee] bg-[#22d3ee] text-[#07090c]"
          }`}
        >
          {tracking ? "Stop GPS Uplink" : "Start GPS Uplink"}
        </button>

        <div className="text-xs text-[#8b98a9] border-t border-[#1f2a37] pt-3">
          <div>Status: {statusMsg}</div>
          {coords && (
            <div className="text-[#34d399] mt-1">
              {coords.lat.toFixed(5)}°N, {coords.lng.toFixed(5)}°E
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
