"use client";

import React, { useMemo, useState, useCallback } from "react";
import Map from "react-map-gl/maplibre";
import DeckGL from "@deck.gl/react";
import { ScatterplotLayer } from "@deck.gl/layers";
import "maplibre-gl/dist/maplibre-gl.css";

export interface WarehousePoint {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
}

export interface ReliefCenterPoint {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
  population_affected: number;
}

export interface VehiclePoint {
  id: string;
  callsign: string;
  region: string;
  lat: number;
  lng: number;
  status: string;
  capacity: number;
}

interface RaahatMapProps {
  warehouses: WarehousePoint[];
  centers: ReliefCenterPoint[];
  vehicles: VehiclePoint[];
}

export const INDIA_VIEW_STATE = {
  longitude: 78.9629,
  latitude: 20.5937,
  zoom: 4.2,
  pitch: 0,
  bearing: 0,
};

const CARTO_DARK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export default function RaahatMap({
  warehouses,
  centers,
  vehicles,
}: RaahatMapProps) {
  const [viewState, setViewState] = useState(INDIA_VIEW_STATE);
  const [cursorCoords, setCursorCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    title: string;
    subtitle: string;
  } | null>(null);

  const resetNationalView = useCallback(() => {
    setViewState({ ...INDIA_VIEW_STATE });
  }, []);

  const layers = useMemo(() => {
    return [
      new ScatterplotLayer<WarehousePoint>({
        id: "warehouses-layer",
        data: warehouses,
        pickable: true,
        opacity: 0.9,
        stroked: true,
        filled: true,
        radiusScale: 1,
        radiusMinPixels: 7,
        radiusMaxPixels: 14,
        lineWidthMinPixels: 1.5,
        getPosition: (d) => [d.lng, d.lat],
        getFillColor: [34, 211, 238, 200],
        getLineColor: [230, 237, 243, 255],
        onHover: (info) => {
          if (info.object) {
            setHoverInfo({
              x: info.x,
              y: info.y,
              title: info.object.name,
              subtitle: `WAREHOUSE • ${info.object.region.toUpperCase()}`,
            });
          } else {
            setHoverInfo(null);
          }
        },
      }),
      new ScatterplotLayer<ReliefCenterPoint>({
        id: "centers-layer",
        data: centers,
        pickable: true,
        opacity: 0.9,
        stroked: true,
        filled: true,
        radiusScale: 1,
        radiusMinPixels: 6,
        radiusMaxPixels: 12,
        lineWidthMinPixels: 1.5,
        getPosition: (d) => [d.lng, d.lat],
        getFillColor: [251, 191, 36, 200],
        getLineColor: [230, 237, 243, 255],
        onHover: (info) => {
          if (info.object) {
            setHoverInfo({
              x: info.x,
              y: info.y,
              title: info.object.name,
              subtitle: `RELIEF CENTER • ${info.object.population_affected} affected`,
            });
          } else {
            setHoverInfo(null);
          }
        },
      }),
      new ScatterplotLayer<VehiclePoint>({
        id: "vehicles-layer",
        data: vehicles,
        pickable: true,
        opacity: 1,
        stroked: true,
        filled: true,
        radiusScale: 1,
        radiusMinPixels: 5,
        radiusMaxPixels: 10,
        lineWidthMinPixels: 1.5,
        getPosition: (d) => [d.lng, d.lat],
        getFillColor: (d) =>
          d.status === "en_route" ? [34, 211, 238, 255] : [52, 211, 153, 230],
        getLineColor: [7, 9, 12, 255],
        onHover: (info) => {
          if (info.object) {
            setHoverInfo({
              x: info.x,
              y: info.y,
              title: info.object.callsign,
              subtitle: `VEHICLE • ${info.object.status.toUpperCase()} • CAP ${info.object.capacity}`,
            });
          } else {
            setHoverInfo(null);
          }
        },
      }),
    ];
  }, [warehouses, centers, vehicles]);

  return (
    <div className="relative w-full h-full bg-[#07090c]">
      <DeckGL
        viewState={viewState}
        onViewStateChange={(e) => setViewState(e.viewState as typeof viewState)}
        controller={true}
        layers={layers}
        onHover={(info) => {
          if (info.coordinate) {
            setCursorCoords({
              lng: info.coordinate[0],
              lat: info.coordinate[1],
            });
          }
        }}
      >
        <Map mapStyle={CARTO_DARK_STYLE} reuseMaps />
      </DeckGL>

      {/* National View Reset Button */}
      <div className="absolute top-16 right-4 z-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={resetNationalView}
          className="px-3 py-1.5 text-xs font-mono uppercase tracking-wider bg-[#0d1117] border border-[#1f2a37] text-[#e6edf3] hover:border-[#22d3ee] focus:outline-none focus:ring-2 focus:ring-[#22d3ee]"
        >
          National View
        </button>
      </div>

      {/* Cursor Lat/Lng Readout */}
      {cursorCoords && (
        <div className="absolute bottom-4 right-4 z-10 px-2.5 py-1 text-[11px] font-mono bg-[#0d1117]/90 border border-[#1f2a37] text-[#8b98a9]">
          {cursorCoords.lat.toFixed(4)}°N, {cursorCoords.lng.toFixed(4)}°E
        </div>
      )}

      {/* Hover Tooltip */}
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-20 px-2.5 py-1.5 bg-[#0d1117] border border-[#22d3ee] text-xs"
          style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}
        >
          <div className="font-semibold text-[#e6edf3]">{hoverInfo.title}</div>
          <div className="font-mono text-[10px] text-[#8b98a9]">
            {hoverInfo.subtitle}
          </div>
        </div>
      )}
    </div>
  );
}
