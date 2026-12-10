"use client";

import React, { useMemo, useState, useCallback, useEffect } from "react";
import Map from "react-map-gl/maplibre";
import { setWorkerUrl } from "maplibre-gl";
import DeckGL from "@deck.gl/react";
import { ScatterplotLayer, PolygonLayer, PathLayer } from "@deck.gl/layers";
import type { LineString, Polygon } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";

if (typeof window !== "undefined") {
  setWorkerUrl("/maplibre-gl-worker.mjs");
}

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

export interface HazardFeature {
  id: string;
  region: string;
  type: string;
  severity: number;
  geojson: Polygon;
  active: boolean;
}

export interface DeliveryRoute {
  id: string;
  status: string;
  eta_min: number;
  route: LineString;
}

interface RaahatMapProps {
  warehouses: WarehousePoint[];
  centers: ReliefCenterPoint[];
  vehicles: VehiclePoint[];
  hazards?: HazardFeature[];
  deliveries?: DeliveryRoute[];
  focusRegion?: string | null;
  showHazards?: boolean;
  showRoutes?: boolean;
}

export const INDIA_VIEW_STATE = {
  longitude: 78.9629,
  latitude: 20.5937,
  zoom: 4.2,
  pitch: 0,
  bearing: 0,
};

const REGION_VIEWS: Record<string, { longitude: number; latitude: number; zoom: number }> = {
  assam: { longitude: 91.7362, latitude: 26.25, zoom: 9.2 },
  kerala: { longitude: 76.32, latitude: 9.85, zoom: 9.2 },
  tamil_nadu: { longitude: 80.15, latitude: 12.6, zoom: 8.5 },
};

const CARTO_DARK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export default function RaahatMap({
  warehouses,
  centers,
  vehicles,
  hazards = [],
  deliveries = [],
  focusRegion = null,
  showHazards = true,
  showRoutes = true,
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

  useEffect(() => {
    if (focusRegion && REGION_VIEWS[focusRegion]) {
      setViewState((prev) => ({
        ...prev,
        ...REGION_VIEWS[focusRegion],
      }));
    }
  }, [focusRegion]);

  const resetNationalView = useCallback(() => {
    setViewState({ ...INDIA_VIEW_STATE });
  }, []);

  const layers = useMemo(() => {
    const result = [];

    if (showHazards) {
      result.push(
        new PolygonLayer<HazardFeature>({
          id: "hazards-layer",
          data: hazards.filter((h) => h.active),
          pickable: true,
          stroked: true,
          filled: true,
          lineWidthMinPixels: 2,
          getPolygon: (d) => d.geojson.coordinates,
          getFillColor: [239, 68, 68, 70],
          getLineColor: [239, 68, 68, 220],
          onHover: (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                title: `HAZARD: ${info.object.type.toUpperCase()}`,
                subtitle: `SEVERITY ${info.object.severity} • ${info.object.region.toUpperCase()}`,
              });
            } else {
              setHoverInfo(null);
            }
          },
        })
      );
    }

    if (showRoutes) {
      result.push(
        new PathLayer<DeliveryRoute>({
          id: "routes-layer",
          data: deliveries.filter((d) => d.status === "en_route"),
          pickable: true,
          widthScale: 1,
          widthMinPixels: 3,
          getPath: (d) => d.route.coordinates as [number, number][],
          getColor: [34, 211, 238, 220],
          onHover: (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                title: "ACTIVE RELIEF CORRIDOR",
                subtitle: `ETA ~${Math.round(info.object.eta_min)} min`,
              });
            } else {
              setHoverInfo(null);
            }
          },
        })
      );
    }

    result.push(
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
      })
    );

    return result;
  }, [warehouses, centers, vehicles, hazards, deliveries, showHazards, showRoutes]);

  return (
    <div className="relative w-full h-full bg-[#07090c]">
      <DeckGL
        viewState={viewState}
        onViewStateChange={(e) => setViewState(e.viewState as typeof viewState)}
        controller={true}
        layers={layers}
        style={{ width: "100%", height: "100%" }}
        onHover={(info) => {
          if (info.coordinate) {
            setCursorCoords({
              lng: info.coordinate[0],
              lat: info.coordinate[1],
            });
          }
        }}
      >
        <Map
          mapStyle={CARTO_DARK_STYLE}
          reuseMaps
          style={{ width: "100%", height: "100%" }}
        />
      </DeckGL>

      {/* National View Reset Button (positioned clear of right-side Demo Guide) */}
      <div className="absolute top-14 left-80 z-10 flex flex-col gap-2">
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
        <div className="absolute bottom-44 right-4 z-10 px-2.5 py-1 text-[11px] font-mono bg-[#0d1117]/90 border border-[#1f2a37] text-[#8b98a9]">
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
