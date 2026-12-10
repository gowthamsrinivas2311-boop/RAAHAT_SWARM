"use client";

import { useEffect, useState, useCallback } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import type { StyleSpecification } from "maplibre-gl";

export interface MapThemeColors {
  bg: string;
  land: string;
  landForeign: string;
  water: string;
  waterLine: string;
  border: string;
  ink: string;
  inkMuted: string;
  route: string;
  routeCasing: string;
  hazard: string;
  panel: string;
}

export const MAP_THEME_TOKENS: Record<"light" | "dark", MapThemeColors> = {
  light: {
    bg: "#F4F1EA",
    land: "#F3EEE2",
    landForeign: "#E1DDD3",
    water: "#A9D3F5",
    waterLine: "#1E6FD9",
    border: "#14213D",
    ink: "#0F172A",
    inkMuted: "#4B5565",
    route: "#14213D",
    routeCasing: "#FFFFFF",
    hazard: "#D62828",
    panel: "#FFFFFF",
  },
  dark: {
    bg: "#0A0E14",
    land: "#141A22",
    landForeign: "#0E131A",
    water: "#0E3A6B",
    waterLine: "#3FA2FF",
    border: "#2B3646",
    ink: "#F2F5F9",
    inkMuted: "#A7B2C3",
    route: "#F2F5F9",
    routeCasing: "#0A0E14",
    hazard: "#FF4545",
    panel: "#11161E",
  },
};

const CARTO_POSITRON_STYLE_URL =
  "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";

let cachedBaseStyle: StyleSpecification | null = null;

function patchInitialStyle(
  rawStyle: StyleSpecification,
  tokens: MapThemeColors,
  showRivers: boolean
): StyleSpecification {
  const style: StyleSpecification = JSON.parse(JSON.stringify(rawStyle));

  // Override basemap layers by id
  style.layers = style.layers.map((layer) => {
    const id = layer.id.toLowerCase();

    // Hide basemap country boundaries, disputed boundaries, foreign country labels, ocean labels
    if (
      id.includes("boundary") ||
      id.includes("admin") ||
      id.includes("place_country") ||
      id.includes("country_label") ||
      id.includes("water_name_ocean") ||
      id.includes("ocean")
    ) {
      return {
        ...layer,
        layout: { ...(layer.layout ?? {}), visibility: "none" },
      };
    }

    if (layer.type === "background") {
      return {
        ...layer,
        paint: { ...(layer.paint ?? {}), "background-color": tokens.landForeign },
      };
    }

    if (id.includes("water") && layer.type === "fill") {
      return {
        ...layer,
        paint: { ...(layer.paint ?? {}), "fill-color": tokens.water },
      };
    }

    if (
      (id.includes("land") || id.includes("earth") || id.includes("park")) &&
      layer.type === "fill"
    ) {
      return {
        ...layer,
        paint: { ...(layer.paint ?? {}), "fill-color": tokens.landForeign },
      };
    }

    if (id.includes("waterway") && layer.type === "line") {
      return {
        ...layer,
        paint: { ...(layer.paint ?? {}), "line-color": tokens.waterLine },
      };
    }

    if (layer.type === "symbol") {
      return {
        ...layer,
        paint: {
          ...(layer.paint ?? {}),
          "text-color": tokens.ink,
          "text-halo-color": tokens.land,
          "text-halo-width": 1.5,
        },
      };
    }

    return layer;
  });

  // Add custom Survey of India boundary, states, and Natural Earth rivers sources
  style.sources = {
    ...style.sources,
    "raahat-india-boundary": {
      type: "geojson",
      data: "/data/india-boundary.geojson",
    },
    "raahat-india-states": {
      type: "geojson",
      data: "/data/india-states.geojson",
    },
    "raahat-india-rivers": {
      type: "geojson",
      data: "/data/india-rivers.geojson",
    },
  };

  // Insert India land fill right above background/water/landcover, and boundaries/rivers above
  const firstSymbolIdx = style.layers.findIndex((l) => l.type === "symbol");
  const insertAt = firstSymbolIdx >= 0 ? firstSymbolIdx : style.layers.length;

  const customLayers = [
    {
      id: "raahat-india-land",
      type: "fill" as const,
      source: "raahat-india-boundary",
      paint: {
        "fill-color": tokens.land,
        "fill-opacity": 0.92,
      },
    },
    {
      id: "raahat-india-coastline",
      type: "line" as const,
      source: "raahat-india-boundary",
      paint: {
        "line-color": tokens.waterLine,
        "line-width": ["interpolate", ["linear"], ["zoom"], 3.5, 1.5, 8, 2.5],
      },
    },
    {
      id: "raahat-india-rivers-line",
      type: "line" as const,
      source: "raahat-india-rivers",
      layout: {
        visibility: showRivers ? ("visible" as const) : ("none" as const),
        "line-cap": "round" as const,
        "line-join": "round" as const,
      },
      paint: {
        "line-color": tokens.waterLine,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          3.6,
          ["max", 1.2, ["-", 4.2, ["*", ["get", "scalerank"], 0.4]]],
          9,
          ["max", 2.2, ["-", 7.5, ["*", ["get", "scalerank"], 0.6]]],
        ],
        "line-opacity": 0.88,
      },
    },
    {
      id: "raahat-india-states-line",
      type: "line" as const,
      source: "raahat-india-states",
      paint: {
        "line-color": tokens.border,
        "line-width": 1.5,
        "line-opacity": 0.65,
      },
    },
    {
      id: "raahat-india-outer-border",
      type: "line" as const,
      source: "raahat-india-boundary",
      paint: {
        "line-color": tokens.border,
        "line-width": 3,
      },
    },
    {
      id: "raahat-india-rivers-label",
      type: "symbol" as const,
      source: "raahat-india-rivers",
      layout: {
        visibility: showRivers ? ("visible" as const) : ("none" as const),
        "symbol-placement": "line" as const,
        "text-field": ["get", "name"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 4, 10, 8, 13],
        "text-max-angle": 30,
      },
      paint: {
        "text-color": tokens.waterLine,
        "text-halo-color": tokens.land,
        "text-halo-width": 1.5,
      },
    },
  ];

  style.layers.splice(insertAt, 0, ...(customLayers as StyleSpecification["layers"]));
  return style;
}

export function useMapTheme(
  mapRef: React.RefObject<MapRef | null>,
  theme: "light" | "dark",
  showRivers: boolean
) {
  const [mapStyle, setMapStyle] = useState<StyleSpecification | null>(null);
  const tokens = MAP_THEME_TOKENS[theme];

  useEffect(() => {
    let active = true;
    async function initStyle() {
      if (!cachedBaseStyle) {
        try {
          const res = await fetch(CARTO_POSITRON_STYLE_URL);
          if (res.ok) {
            cachedBaseStyle = (await res.json()) as StyleSpecification;
          }
        } catch {
          // Offline fallback minimal vector-free style
          cachedBaseStyle = {
            version: 8,
            sources: {},
            layers: [
              {
                id: "background",
                type: "background",
                paint: { "background-color": "#A9D3F5" },
              },
            ],
          };
        }
      }
      if (active && cachedBaseStyle) {
        setMapStyle(patchInitialStyle(cachedBaseStyle, MAP_THEME_TOKENS[theme], showRivers));
      }
    }
    initStyle();
    return () => {
      active = false;
    };
    // Build initial style once; theme & river changes update paint properties live!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyThemeAndToggles = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;

    const t = MAP_THEME_TOKENS[theme];
    const layers = map.getStyle()?.layers ?? [];
    if (layers.length === 0) return;

    for (const layer of layers) {
      const id = layer.id.toLowerCase();
      try {
        if (layer.type === "background") {
          map.setPaintProperty(layer.id, "background-color", t.landForeign);
        } else if (id === "raahat-india-land") {
          map.setPaintProperty(layer.id, "fill-color", t.land);
        } else if (id === "raahat-india-coastline") {
          map.setPaintProperty(layer.id, "line-color", t.waterLine);
        } else if (id === "raahat-india-rivers-line") {
          map.setPaintProperty(layer.id, "line-color", t.waterLine);
          map.setLayoutProperty(
            layer.id,
            "visibility",
            showRivers ? "visible" : "none"
          );
        } else if (id === "raahat-india-rivers-label") {
          map.setPaintProperty(layer.id, "text-color", t.waterLine);
          map.setPaintProperty(layer.id, "text-halo-color", t.land);
          map.setLayoutProperty(
            layer.id,
            "visibility",
            showRivers ? "visible" : "none"
          );
        } else if (
          id === "raahat-india-states-line" ||
          id === "raahat-india-outer-border"
        ) {
          map.setPaintProperty(layer.id, "line-color", t.border);
        } else if (id.includes("water") && layer.type === "fill") {
          map.setPaintProperty(layer.id, "fill-color", t.water);
        } else if (
          (id.includes("land") || id.includes("earth") || id.includes("park")) &&
          layer.type === "fill"
        ) {
          map.setPaintProperty(layer.id, "fill-color", t.landForeign);
        } else if (layer.type === "symbol") {
          map.setPaintProperty(layer.id, "text-color", t.ink);
          map.setPaintProperty(layer.id, "text-halo-color", t.land);
        }
      } catch {
        // Ignore immutable properties on specific basemap layers
      }
    }
  }, [mapRef, theme, showRivers]);

  useEffect(() => {
    applyThemeAndToggles();
  }, [applyThemeAndToggles]);

  return { mapStyle, tokens, applyThemeAndToggles };
}
