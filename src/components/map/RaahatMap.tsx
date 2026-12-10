"use client";

import React, { useMemo, useState, useCallback, useEffect, useRef } from "react";
import Map, { ScaleControl, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl } from "maplibre-gl";
import DeckGL from "@deck.gl/react";
import {
  ScatterplotLayer,
  PolygonLayer,
  PathLayer,
  IconLayer,
  TextLayer,
} from "@deck.gl/layers";
import Supercluster from "supercluster";
import * as turf from "@turf/turf";
import type { LineString, Polygon } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { useMapTheme } from "@/hooks/useMapTheme";
import { getRuntimeIconAtlas, ICON_MAPPING } from "@/lib/map-atlas";
import MapLegend from "./MapLegend";

if (typeof window !== "undefined") {
  setWorkerUrl("/maplibre-gl-worker.mjs");
}

export interface WarehousePoint {
  id: string;
  name: string;
  state?: string;
  region: string;
  lat: number;
  lng: number;
}

export interface ReliefCenterPoint {
  id: string;
  name: string;
  state?: string;
  region: string;
  lat: number;
  lng: number;
  population_affected: number;
}

export interface VehiclePoint {
  id: string;
  callsign: string;
  state?: string;
  region: string;
  lat: number;
  lng: number;
  status: string;
  capacity: number;
  bearing?: number;
}

export interface HazardFeature {
  id: string;
  region: string;
  state?: string;
  type: string;
  severity: number;
  geojson: Polygon & { track?: number[][]; label?: string };
  active: boolean;
}

export interface RouteCandidateRecord {
  label: string;
  geometry: LineString;
  durationMin: number;
  distanceKm: number;
  status: "chosen" | "rejected";
  rejectedByHazardId?: string | null;
  intersectionPoint?: [number, number] | null;
}

export interface DeliveryRoute {
  id: string;
  request_id?: string;
  vehicle_id?: string;
  status: string;
  eta_min: number;
  route: LineString;
  route_candidates?: RouteCandidateRecord[];
}

export interface WeatherPointRow {
  id: string;
  name: string;
  state: string;
  region: string;
  lat: number;
  lng: number;
  precipitation: number;
  wind_speed: number;
  risk_score: number;
  updated_at: string;
}

export interface SelectedEntity {
  kind: "depot" | "center" | "vehicle" | "delivery";
  id: string;
  title: string;
  subtitle: string;
  meta?: Record<string, unknown>;
}

interface RaahatMapProps {
  theme: "light" | "dark";
  warehouses: WarehousePoint[];
  centers: ReliefCenterPoint[];
  vehicles: VehiclePoint[];
  hazards?: HazardFeature[];
  deliveries?: DeliveryRoute[];
  weatherPoints?: WeatherPointRow[];
  focusRegion?: string | null;
  focusCoords?: { lat: number; lng: number; zoom?: number } | null;
  showHazards?: boolean;
  showRoutes?: boolean;
  showRivers?: boolean;
  showRainSurface?: boolean;
  showRoutingReasoning?: boolean;
  onToggleRivers?: () => void;
  onToggleRainSurface?: () => void;
  onOpenTable?: () => void;
  onSelectEntity?: (entity: SelectedEntity) => void;
}

export const INDIA_VIEW_STATE = {
  longitude: 79.5,
  latitude: 22.3,
  zoom: 3.85,
  pitch: 0,
  bearing: 0,
};

const REGION_CHIPS: Array<{
  id: string;
  label: string;
  longitude: number;
  latitude: number;
  zoom: number;
}> = [
  { id: "national", label: "National", longitude: 79.5, latitude: 22.0, zoom: 4.1 },
  { id: "northeast", label: "Northeast / Assam", longitude: 92.2, latitude: 26.2, zoom: 7.2 },
  { id: "east", label: "East / Bihar & Odisha", longitude: 86.2, latitude: 22.2, zoom: 6.2 },
  { id: "south", label: "South / Kerala & TN", longitude: 78.2, latitude: 12.8, zoom: 6.0 },
  { id: "west", label: "West / MH & Gujarat", longitude: 72.8, latitude: 20.5, zoom: 6.2 },
  { id: "north", label: "North / UP & Delhi", longitude: 78.5, latitude: 28.5, zoom: 6.2 },
];

const REGION_VIEW_MAP: Record<
  string,
  { longitude: number; latitude: number; zoom: number }
> = {
  national: { longitude: 79.5, latitude: 22.0, zoom: 4.1 },
  northeast: { longitude: 92.0, latitude: 26.25, zoom: 7.5 },
  assam: { longitude: 91.74, latitude: 26.25, zoom: 8.5 },
  east: { longitude: 85.9, latitude: 20.4, zoom: 6.8 },
  south: { longitude: 77.6, latitude: 11.4, zoom: 6.4 },
  kerala: { longitude: 76.32, latitude: 9.85, zoom: 8.5 },
  tamil_nadu: { longitude: 80.15, latitude: 12.6, zoom: 7.8 },
  west: { longitude: 72.8, latitude: 20.4, zoom: 6.4 },
  north: { longitude: 78.5, latitude: 28.5, zoom: 6.4 },
};

function generateHatchSegments(
  poly: Polygon,
  stepDeg: number,
  cross: boolean
): Array<[number, number][]> {
  const b = turf.bbox(poly);
  const [minX, minY, maxX, maxY] = b;
  const feature = turf.polygon(poly.coordinates);
  const lines: Array<[number, number][]> = [];

  for (let x = minX - (maxY - minY); x <= maxX + (maxY - minY); x += stepDeg) {
    const diag1 = turf.lineString([
      [x, minY],
      [x + (maxY - minY), maxY],
    ]);
    try {
      const split = turf.lineSplit(diag1, feature);
      for (const seg of split.features) {
        const mid = turf.midpoint(
          turf.point(seg.geometry.coordinates[0]),
          turf.point(seg.geometry.coordinates[seg.geometry.coordinates.length - 1])
        );
        if (turf.booleanPointInPolygon(mid, feature)) {
          lines.push(seg.geometry.coordinates as [number, number][]);
        }
      }
    } catch {
      // skip edge geometry
    }
    if (cross) {
      const diag2 = turf.lineString([
        [x, maxY],
        [x + (maxY - minY), minY],
      ]);
      try {
        const split2 = turf.lineSplit(diag2, feature);
        for (const seg of split2.features) {
          const mid = turf.midpoint(
            turf.point(seg.geometry.coordinates[0]),
            turf.point(seg.geometry.coordinates[seg.geometry.coordinates.length - 1])
          );
          if (turf.booleanPointInPolygon(mid, feature)) {
            lines.push(seg.geometry.coordinates as [number, number][]);
          }
        }
      } catch {
        // skip
      }
    }
  }
  return lines;
}

function buildDashedSegments(coords: [number, number][]): Array<[number, number][]> {
  const segs: Array<[number, number][]> = [];
  if (coords.length < 2) return segs;
  const line = turf.lineString(coords);
  const totalKm = turf.length(line, { units: "kilometers" });
  const dashKm = 4;
  for (let d = 0; d < totalKm; d += dashKm * 2) {
    const p1 = turf.along(line, d, { units: "kilometers" }).geometry.coordinates as [number, number];
    const p2 = turf.along(line, Math.min(totalKm, d + dashKm), { units: "kilometers" }).geometry.coordinates as [number, number];
    segs.push([p1, p2]);
  }
  return segs;
}

export default function RaahatMap({
  theme,
  warehouses,
  centers,
  vehicles,
  hazards = [],
  deliveries = [],
  weatherPoints = [],
  focusRegion = null,
  focusCoords = null,
  showHazards = true,
  showRoutes = true,
  showRivers = true,
  showRainSurface = true,
  showRoutingReasoning = false,
  onToggleRivers,
  onToggleRainSurface,
  onOpenTable,
  onSelectEntity,
}: RaahatMapProps) {
  const mapRef = useRef<MapRef | null>(null);
  const { mapStyle, tokens, applyThemeAndToggles } = useMapTheme(
    mapRef,
    theme,
    showRivers
  );

  const [viewState, setViewState] = useState(INDIA_VIEW_STATE);
  const [activeChip, setActiveChip] = useState("national");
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

  const flyToLocation = useCallback(
    (lng: number, latitude: number, zoom: number) => {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setViewState((prev) => ({
        ...prev,
        longitude: lng,
        latitude,
        zoom,
      }));
      mapRef.current?.getMap()?.flyTo({
        center: [lng, latitude],
        zoom,
        duration: reduced ? 0 : 850,
      });
    },
    []
  );

  useEffect(() => {
    if (focusRegion && REGION_VIEW_MAP[focusRegion]) {
      const v = REGION_VIEW_MAP[focusRegion];
      setActiveChip(focusRegion);
      flyToLocation(v.longitude, v.latitude, v.zoom);
    }
  }, [focusRegion, flyToLocation]);

  useEffect(() => {
    if (focusCoords) {
      flyToLocation(focusCoords.lng, focusCoords.lat, focusCoords.zoom ?? 8.5);
    }
  }, [focusCoords, flyToLocation]);

  // Build supercluster index for depots, centers, and idle vehicles
  const { clusters, unclusteredEnRoute } = useMemo(() => {
    const features: Array<
      GeoJSON.Feature<
        GeoJSON.Point,
        {
          cluster?: boolean;
          point_count?: number;
          entityKind: "depot" | "center" | "vehicle";
          icon: string;
          bearing: number;
          id: string;
          title: string;
          subtitle: string;
          raw: unknown;
        }
      >
    > = [];

    for (const w of warehouses) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [w.lng, w.lat] },
        properties: {
          entityKind: "depot",
          icon: "depot",
          bearing: 0,
          id: w.id,
          title: w.name,
          subtitle: `DEPOT • ${w.state ?? w.region}`,
          raw: w,
        },
      });
    }

    for (const c of centers) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [c.lng, c.lat] },
        properties: {
          entityKind: "center",
          icon: "center",
          bearing: 0,
          id: c.id,
          title: c.name,
          subtitle: `RELIEF CENTER • ${c.state ?? c.region} • ${c.population_affected} affected`,
          raw: c,
        },
      });
    }

    const enRouteList: VehiclePoint[] = [];
    for (const v of vehicles) {
      if (v.status === "en_route") {
        enRouteList.push(v);
      } else {
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [v.lng, v.lat] },
          properties: {
            entityKind: "vehicle",
            icon: v.status === "delivered" ? "vehicle_delivered" : "vehicle_idle",
            bearing: v.bearing ?? 0,
            id: v.id,
            title: v.callsign,
            subtitle: `VEHICLE • ${v.status.toUpperCase()} • CAP ${v.capacity}`,
            raw: v,
          },
        });
      }
    }

    const index = new Supercluster({
      radius: 42,
      maxZoom: 8,
    });
    index.load(features);
    const z = Math.floor(viewState.zoom);
    const cls = index.getClusters([64, 5, 100, 39], z);

    return { clusters: cls, unclusteredEnRoute: enRouteList };
  }, [warehouses, centers, vehicles, viewState.zoom]);

  // IDW Rain Risk Surface cells
  const rainGridCells = useMemo(() => {
    if (!showRainSurface || weatherPoints.length === 0) return [];
    const cells: Array<{ polygon: [number, number][]; risk: number }> = [];
    const step = 1.6;
    for (let lng = 68; lng <= 96; lng += step) {
      for (let lat = 8; lat <= 35; lat += step) {
        // Quick India land envelope filter
        if (lat < 10 && (lng < 75 || lng > 81)) continue;
        if (lat > 28 && lng > 89) continue;
        if (lat < 20 && lng > 88) continue;

        let num = 0;
        let den = 0;
        let minDist = Infinity;
        for (const wp of weatherPoints) {
          const d2 = (lng - wp.lng) ** 2 + (lat - wp.lat) ** 2;
          if (d2 < minDist) minDist = d2;
          const w = 1 / Math.max(0.05, d2);
          num += w * wp.risk_score;
          den += w;
        }
        if (minDist > 16) continue;
        const risk = Math.min(100, Math.round(num / den));
        cells.push({
          risk,
          polygon: [
            [lng - step / 2, lat - step / 2],
            [lng + step / 2, lat - step / 2],
            [lng + step / 2, lat + step / 2],
            [lng - step / 2, lat + step / 2],
          ],
        });
      }
    }
    return cells;
  }, [showRainSurface, weatherPoints]);

  // Hatch lines + cyclone track for active hazards
  const { floodHatchPaths, cycloneHatchPaths, cycloneTracks, cycloneLabels } =
    useMemo(() => {
      const fPaths: Array<[number, number][]> = [];
      const cPaths: Array<[number, number][]> = [];
      const tracks: Array<{ path: [number, number][]; label: string }> = [];
      const labels: Array<{ position: [number, number]; text: string }> = [];

      for (const h of hazards.filter((x) => x.active)) {
        const isCyclone = h.type === "cyclone";
        const segs = generateHatchSegments(
          h.geojson,
          isCyclone ? 0.14 : 0.03,
          isCyclone
        );
        if (isCyclone) {
          cPaths.push(...segs);
          if (h.geojson.track && h.geojson.track.length >= 2) {
            tracks.push({
              path: h.geojson.track as [number, number][],
              label: h.geojson.label ?? "SAMPLE CYCLONE TRACK",
            });
            const lastPt = h.geojson.track[h.geojson.track.length - 1];
            labels.push({
              position: [lastPt[0], lastPt[1] + 0.35],
              text: h.geojson.label ?? "SAMPLE CYCLONE TRACK",
            });
          }
        } else {
          fPaths.push(...segs);
        }
      }
      return {
        floodHatchPaths: fPaths,
        cycloneHatchPaths: cPaths,
        cycloneTracks: tracks,
        cycloneLabels: labels,
      };
    }, [hazards]);

  // Rejected route dashes + X intersections for "Why This Route"
  const { rejectedDashSegments, intersectionPoints } = useMemo(() => {
    const dashes: Array<{ path: [number, number][]; label: string }> = [];
    const hits: Array<{ position: [number, number]; label: string }> = [];

    if (!showRoutingReasoning) {
      return { rejectedDashSegments: dashes, intersectionPoints: hits };
    }

    for (const del of deliveries) {
      for (const cand of del.route_candidates ?? []) {
        if (cand.status === "rejected" && cand.geometry?.coordinates) {
          const segs = buildDashedSegments(
            cand.geometry.coordinates as [number, number][]
          );
          for (const s of segs) {
            dashes.push({ path: s, label: cand.label });
          }
          if (cand.intersectionPoint) {
            hits.push({
              position: cand.intersectionPoint,
              label: `${cand.label} hit hazard`,
            });
          }
        }
      }
    }
    return { rejectedDashSegments: dashes, intersectionPoints: hits };
  }, [deliveries, showRoutingReasoning]);

  // Weather updated stamp
  const weatherStamp = useMemo(() => {
    if (weatherPoints.length === 0) return "Weather: sample baseline";
    const latest = weatherPoints[0]?.updated_at;
    if (!latest) return "Weather: live grid";
    const d = new Date(latest);
    const minAgo = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
    return `Weather updated ${d.toISOString().slice(11, 16)} UTC (${minAgo} min ago)`;
  }, [weatherPoints]);

  const layers = useMemo(() => {
    const atlas = getRuntimeIconAtlas();
    const result = [];

    if (showRainSurface && rainGridCells.length > 0) {
      result.push(
        new PolygonLayer<{ polygon: [number, number][]; risk: number }>({
          id: "rain-surface-layer",
          data: rainGridCells,
          filled: true,
          stroked: false,
          getPolygon: (d) => d.polygon,
          getFillColor: (d) => {
            if (d.risk >= 65) return [214, 40, 40, 85];
            if (d.risk >= 40) return [255, 138, 31, 75];
            if (d.risk >= 20) return [255, 210, 63, 60];
            return [53, 208, 127, 40];
          },
        }),
        new ScatterplotLayer<WeatherPointRow>({
          id: "weather-points-layer",
          data: weatherPoints,
          pickable: true,
          radiusMinPixels: 3,
          radiusMaxPixels: 5,
          getPosition: (d) => [d.lng, d.lat],
          getFillColor: (d) =>
            d.risk_score >= 50 ? [214, 40, 40, 220] : [30, 111, 217, 180],
          onHover: (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                title: `${info.object.name} (${info.object.state})`,
                subtitle: `Rain: ${info.object.precipitation}mm • Wind: ${info.object.wind_speed}km/h • Risk ${info.object.risk_score}`,
              });
            } else {
              setHoverInfo(null);
            }
          },
        })
      );
    }

    if (showHazards) {
      result.push(
        new PolygonLayer<HazardFeature>({
          id: "hazards-fill-layer",
          data: hazards.filter((h) => h.active),
          pickable: true,
          stroked: true,
          filled: true,
          lineWidthMinPixels: 2.5,
          getPolygon: (d) => d.geojson.coordinates,
          getFillColor:
            theme === "light" ? [214, 40, 40, 45] : [255, 69, 69, 55],
          getLineColor:
            theme === "light" ? [214, 40, 40, 235] : [255, 69, 69, 235],
          onHover: (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                title: `HAZARD: ${info.object.type.toUpperCase()}`,
                subtitle: `${info.object.state ?? info.object.region} • SEVERITY ${info.object.severity}`,
              });
            } else {
              setHoverInfo(null);
            }
          },
        }),
        new PathLayer<[number, number][]>({
          id: "flood-hatch-layer",
          data: floodHatchPaths,
          widthMinPixels: 1.5,
          getPath: (d) => d,
          getColor:
            theme === "light" ? [214, 40, 40, 180] : [255, 69, 69, 180],
        }),
        new PathLayer<[number, number][]>({
          id: "cyclone-hatch-layer",
          data: cycloneHatchPaths,
          widthMinPixels: 1.5,
          getPath: (d) => d,
          getColor:
            theme === "light" ? [214, 40, 40, 180] : [255, 69, 69, 180],
        }),
        new PathLayer<{ path: [number, number][]; label: string }>({
          id: "cyclone-track-layer",
          data: cycloneTracks,
          widthMinPixels: 3,
          getPath: (d) => d.path,
          getColor: [255, 138, 31, 240],
        }),
        new TextLayer<{ position: [number, number]; text: string }>({
          id: "cyclone-label-layer",
          data: cycloneLabels,
          getPosition: (d) => d.position,
          getText: (d) => d.text,
          getSize: 12,
          getColor: theme === "light" ? [214, 40, 40, 255] : [255, 210, 63, 255],
          background: true,
          getBackgroundColor:
            theme === "light" ? [255, 255, 255, 230] : [17, 22, 30, 230],
          backgroundPadding: [4, 2],
        })
      );
    }

    if (showRoutes) {
      const activeDeliveries = deliveries.filter(
        (d) => d.status === "en_route" || d.status === "delivered"
      );
      // Casing + inner route line
      result.push(
        new PathLayer<DeliveryRoute>({
          id: "routes-casing-layer",
          data: activeDeliveries,
          widthMinPixels: 6,
          getPath: (d) => d.route.coordinates as [number, number][],
          getColor:
            theme === "light" ? [255, 255, 255, 240] : [10, 14, 20, 240],
        }),
        new PathLayer<DeliveryRoute>({
          id: "routes-layer",
          data: activeDeliveries,
          pickable: true,
          widthMinPixels: 3.5,
          getPath: (d) => d.route.coordinates as [number, number][],
          getColor:
            theme === "light" ? [20, 33, 61, 255] : [242, 245, 249, 255],
          onClick: (info) => {
            if (info.object && onSelectEntity) {
              onSelectEntity({
                kind: "delivery",
                id: info.object.id,
                title: `Delivery ${info.object.id.slice(0, 8)}`,
                subtitle: `Status: ${info.object.status} • ETA ${Math.round(info.object.eta_min)}m`,
                meta: { delivery: info.object },
              });
            }
          },
          onHover: (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                title: "CHOSEN SAFE ROUTE",
                subtitle: `ETA ~${Math.round(info.object.eta_min)} min • Click for routing reasoning`,
              });
            } else {
              setHoverInfo(null);
            }
          },
        })
      );

      if (showRoutingReasoning) {
        result.push(
          new PathLayer<{ path: [number, number][]; label: string }>({
            id: "rejected-routes-layer",
            data: rejectedDashSegments,
            widthMinPixels: 3,
            getPath: (d) => d.path,
            getColor:
              theme === "light" ? [214, 40, 40, 230] : [255, 69, 69, 230],
          }),
          new IconLayer<{ position: [number, number]; label: string }>({
            id: "rejected-x-layer",
            data: intersectionPoints,
            iconAtlas: atlas,
            iconMapping: ICON_MAPPING,
            getIcon: () => "hazard_x",
            getPosition: (d) => d.position,
            getSize: 28,
            pickable: true,
            onHover: (info) => {
              if (info.object) {
                setHoverInfo({
                  x: info.x,
                  y: info.y,
                  title: "ROUTE INTERSECTION",
                  subtitle: info.object.label,
                });
              } else {
                setHoverInfo(null);
              }
            },
          })
        );
      }
    }

    // Clustered points vs Unclustered IconLayer
    const clusterFeatures = clusters.filter((c) => c.properties?.cluster);
    const singleFeatures = clusters.filter((c) => !c.properties?.cluster);

    if (clusterFeatures.length > 0) {
      result.push(
        new ScatterplotLayer({
          id: "clusters-circle-layer",
          data: clusterFeatures,
          pickable: true,
          radiusMinPixels: 15,
          radiusMaxPixels: 24,
          stroked: true,
          lineWidthMinPixels: 2,
          getPosition: (d: GeoJSON.Feature<GeoJSON.Point>) =>
            d.geometry.coordinates as [number, number],
          getFillColor: [15, 27, 51, 245],
          getLineColor: [255, 138, 31, 255],
          onClick: (info) => {
            if (info.object) {
              const [lng, lat] = (info.object as GeoJSON.Feature<GeoJSON.Point>)
                .geometry.coordinates;
              flyToLocation(lng, lat, Math.min(9, viewState.zoom + 2.2));
            }
          },
        }),
        new TextLayer({
          id: "clusters-count-layer",
          data: clusterFeatures,
          getPosition: (d: GeoJSON.Feature<GeoJSON.Point>) =>
            d.geometry.coordinates as [number, number],
          getText: (d: GeoJSON.Feature<GeoJSON.Point, { point_count?: number }>) =>
            String(d.properties.point_count ?? ""),
          getSize: 13,
          getColor: [255, 255, 255, 255],
        })
      );
    }

    if (atlas) {
      result.push(
        new IconLayer({
          id: "entities-icon-layer",
          data: singleFeatures,
          iconAtlas: atlas,
          iconMapping: ICON_MAPPING,
          pickable: true,
          getIcon: (d: GeoJSON.Feature<GeoJSON.Point, { icon: string }>) =>
            d.properties.icon,
          getPosition: (d: GeoJSON.Feature<GeoJSON.Point>) =>
            d.geometry.coordinates as [number, number],
          getSize: 28,
          getAngle: (d: GeoJSON.Feature<GeoJSON.Point, { bearing: number }>) =>
            -(d.properties.bearing ?? 0),
          onClick: (info) => {
            if (info.object && onSelectEntity) {
              const p = info.object.properties;
              onSelectEntity({
                kind: p.entityKind,
                id: p.id,
                title: p.title,
                subtitle: p.subtitle,
                meta: { raw: p.raw },
              });
            }
          },
          onHover: (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                title: info.object.properties.title,
                subtitle: info.object.properties.subtitle,
              });
            } else {
              setHoverInfo(null);
            }
          },
        }),
        // En-route vehicles ALWAYS unclustered
        new IconLayer<VehiclePoint>({
          id: "en-route-vehicles-layer",
          data: unclusteredEnRoute,
          iconAtlas: atlas,
          iconMapping: ICON_MAPPING,
          pickable: true,
          getIcon: () => "vehicle_en_route",
          getPosition: (d) => [d.lng, d.lat],
          getSize: 34,
          getAngle: (d) => -(d.bearing ?? 0),
          onClick: (info) => {
            if (info.object && onSelectEntity) {
              onSelectEntity({
                kind: "vehicle",
                id: info.object.id,
                title: info.object.callsign,
                subtitle: `VEHICLE EN ROUTE • CAP ${info.object.capacity}`,
                meta: { raw: info.object },
              });
            }
          },
          onHover: (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                title: info.object.callsign,
                subtitle: `EN ROUTE • ${info.object.state ?? info.object.region}`,
              });
            } else {
              setHoverInfo(null);
            }
          },
        })
      );
    }

    return result;
  }, [
    showRainSurface,
    rainGridCells,
    weatherPoints,
    showHazards,
    hazards,
    theme,
    floodHatchPaths,
    cycloneHatchPaths,
    cycloneTracks,
    cycloneLabels,
    showRoutes,
    deliveries,
    showRoutingReasoning,
    rejectedDashSegments,
    intersectionPoints,
    clusters,
    unclusteredEnRoute,
    flyToLocation,
    viewState.zoom,
    onSelectEntity,
  ]);

  return (
    <div className="relative w-full h-full flex flex-col bg-[var(--bg)]">
      {/* Top Map Toolbar: Region Chips + Layer Toggles + Weather Stamp */}
      <div className="z-10 bg-[var(--panel)] border-b-2 border-[var(--border)] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Region quick navigation"
          className="flex items-center gap-1 flex-wrap"
        >
          {REGION_CHIPS.map((chip) => {
            const active = activeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setActiveChip(chip.id);
                  flyToLocation(chip.longitude, chip.latitude, chip.zoom);
                }}
                className={`px-2 py-1 text-[11px] font-display uppercase border-2 border-[var(--border)] rounded-[2px] cursor-pointer ${
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "bg-[var(--panel-raised)] text-[var(--ink)]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
            {weatherStamp}
          </span>
          {onToggleRivers && (
            <button
              type="button"
              aria-pressed={showRivers}
              onClick={onToggleRivers}
              className={`px-2 py-1 text-[11px] font-display uppercase border-2 border-[var(--border)] rounded-[2px] cursor-pointer ${
                showRivers
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "bg-[var(--panel-raised)] text-[var(--ink)]"
              }`}
            >
              Rivers
            </button>
          )}
          {onToggleRainSurface && (
            <button
              type="button"
              aria-pressed={showRainSurface}
              onClick={onToggleRainSurface}
              className={`px-2 py-1 text-[11px] font-display uppercase border-2 border-[var(--border)] rounded-[2px] cursor-pointer ${
                showRainSurface
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "bg-[var(--panel-raised)] text-[var(--ink)]"
              }`}
            >
              Rain Risk
            </button>
          )}
          {onOpenTable && (
            <button
              type="button"
              onClick={onOpenTable}
              className="px-2 py-1 text-[11px] btn-secondary"
            >
              Table View
            </button>
          )}
        </div>
      </div>

      {/* Map Canvas Container */}
      <div className="relative flex-1 min-h-0 w-full">
        {mapStyle && (
          <DeckGL
            viewState={viewState}
            onViewStateChange={(e) =>
              setViewState(e.viewState as typeof viewState)
            }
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
              ref={mapRef}
              mapStyle={mapStyle}
              reuseMaps
              minZoom={3.6}
              maxBounds={[62, 4, 102, 40]}
              onLoad={() => applyThemeAndToggles()}
              style={{ width: "100%", height: "100%" }}
            >
              <ScaleControl position="bottom-left" unit="metric" />
            </Map>
          </DeckGL>
        )}

        {/* Collapsible Map Legend */}
        <div className="absolute top-3 left-3 z-10">
          <MapLegend />
        </div>

        {/* Cursor Lat/Lng Readout */}
        {cursorCoords && (
          <div className="absolute bottom-3 right-3 z-10 px-2.5 py-1 text-xs font-mono-tabular bg-[var(--panel)] border-2 border-[var(--border)] text-[var(--ink)] rounded-[2px]">
            {cursorCoords.lat.toFixed(4)}°N, {cursorCoords.lng.toFixed(4)}°E
          </div>
        )}

        {/* Sample Data UI Footnote (clear of bottom-right attribution & bottom-left scale bar) */}
        <div className="hidden sm:block absolute bottom-11 left-3 z-10 px-2 py-0.5 text-[10px] font-mono-tabular bg-[var(--panel)]/95 border border-[var(--border)] text-[var(--ink-muted)] rounded-[2px]">
          Sample data &amp; simulated telemetry
        </div>

        {/* Hover Tooltip */}
        {hoverInfo && (
          <div
            className="pointer-events-none absolute z-20 px-2.5 py-1.5 bg-[var(--panel)] border-2 border-[var(--border)] text-xs rounded-[2px]"
            style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}
          >
            <div className="font-display text-xs text-[var(--ink)]">
              {hoverInfo.title}
            </div>
            <div className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
              {hoverInfo.subtitle}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
