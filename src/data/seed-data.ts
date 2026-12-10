import type { Region, ReliefItem } from "@/lib/schemas";
import type { Polygon } from "geojson";

export interface SeedWarehouse {
  id: string;
  name: string;
  region: Region;
  lat: number;
  lng: number;
}

export interface SeedInventory {
  warehouse_id: string;
  item: ReliefItem;
  qty: number;
}

export interface SeedReliefCenter {
  id: string;
  name: string;
  region: Region;
  lat: number;
  lng: number;
  population_affected: number;
}

export interface SeedVehicle {
  id: string;
  callsign: string;
  region: Region;
  lat: number;
  lng: number;
  status: "idle" | "en_route" | "delivered" | "offline";
  capacity: number;
}

export interface SeedHazard {
  id: string;
  region: Region;
  type: string;
  severity: number;
  geojson: Polygon;
  source: "weather" | "manual";
  active: boolean;
}

export const SEED_WAREHOUSES: SeedWarehouse[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    name: "Guwahati Central Depot",
    region: "assam",
    lat: 26.1445,
    lng: 91.7362,
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    name: "Kochi Port Logistics Hub",
    region: "kerala",
    lat: 9.9312,
    lng: 76.2673,
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    name: "Chennai Red Hills Depot",
    region: "tamil_nadu",
    lat: 13.1912,
    lng: 80.1844,
  },
];

export const SEED_INVENTORY: SeedInventory[] = [
  { warehouse_id: "11111111-1111-4111-8111-111111111101", item: "water_kits", qty: 1200 },
  { warehouse_id: "11111111-1111-4111-8111-111111111101", item: "food_packs", qty: 900 },
  { warehouse_id: "11111111-1111-4111-8111-111111111101", item: "medical_kits", qty: 450 },
  { warehouse_id: "11111111-1111-4111-8111-111111111101", item: "blankets", qty: 600 },
  { warehouse_id: "11111111-1111-4111-8111-111111111102", item: "water_kits", qty: 1000 },
  { warehouse_id: "11111111-1111-4111-8111-111111111102", item: "food_packs", qty: 1100 },
  { warehouse_id: "11111111-1111-4111-8111-111111111102", item: "medical_kits", qty: 500 },
  { warehouse_id: "11111111-1111-4111-8111-111111111102", item: "blankets", qty: 400 },
  { warehouse_id: "11111111-1111-4111-8111-111111111103", item: "water_kits", qty: 1500 },
  { warehouse_id: "11111111-1111-4111-8111-111111111103", item: "food_packs", qty: 800 },
  { warehouse_id: "11111111-1111-4111-8111-111111111103", item: "medical_kits", qty: 600 },
  { warehouse_id: "11111111-1111-4111-8111-111111111103", item: "blankets", qty: 750 },
];

export const SEED_RELIEF_CENTERS: SeedReliefCenter[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    name: "Nalbari Flood Camp",
    region: "assam",
    lat: 26.4457,
    lng: 91.4414,
    population_affected: 1850,
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    name: "Morigaon Relief Shelter",
    region: "assam",
    lat: 26.2528,
    lng: 92.3408,
    population_affected: 2400,
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    name: "Aluva Riverside Camp",
    region: "kerala",
    lat: 10.1004,
    lng: 76.357,
    population_affected: 1600,
  },
  {
    id: "22222222-2222-4222-8222-222222222204",
    name: "Kuttanad Relief Center",
    region: "kerala",
    lat: 9.45,
    lng: 76.4333,
    population_affected: 2100,
  },
  {
    id: "22222222-2222-4222-8222-222222222205",
    name: "Tambaram Shelter Hub",
    region: "tamil_nadu",
    lat: 12.9249,
    lng: 80.1,
    population_affected: 1950,
  },
  {
    id: "22222222-2222-4222-8222-222222222206",
    name: "Cuddalore Coastal Camp",
    region: "tamil_nadu",
    lat: 11.748,
    lng: 79.7714,
    population_affected: 2700,
  },
];

export const SEED_VEHICLES: SeedVehicle[] = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    callsign: "ASM-01",
    region: "assam",
    lat: 26.158,
    lng: 91.705,
    status: "idle",
    capacity: 500,
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    callsign: "ASM-02",
    region: "assam",
    lat: 26.132,
    lng: 91.789,
    status: "idle",
    capacity: 800,
  },
  {
    id: "33333333-3333-4333-8333-333333333303",
    callsign: "KER-01",
    region: "kerala",
    lat: 9.965,
    lng: 76.29,
    status: "idle",
    capacity: 600,
  },
  {
    id: "33333333-3333-4333-8333-333333333304",
    callsign: "KER-02",
    region: "kerala",
    lat: 9.91,
    lng: 76.25,
    status: "idle",
    capacity: 750,
  },
  {
    id: "33333333-3333-4333-8333-333333333305",
    callsign: "TN-01",
    region: "tamil_nadu",
    lat: 13.14,
    lng: 80.21,
    status: "idle",
    capacity: 650,
  },
  {
    id: "33333333-3333-4333-8333-333333333306",
    callsign: "TN-02",
    region: "tamil_nadu",
    lat: 13.0827,
    lng: 80.2707,
    status: "idle",
    capacity: 900,
  },
];

export const SEED_HAZARDS: SeedHazard[] = [
  {
    id: "44444444-4444-4444-8444-444444444401",
    region: "assam",
    type: "flood",
    severity: 2,
    source: "weather",
    active: true,
    geojson: {
      type: "Polygon",
      coordinates: [
        [
          [91.65, 26.31],
          [91.69, 26.28],
          [91.65, 26.25],
          [91.61, 26.28],
          [91.65, 26.31],
        ],
      ],
    },
  },
  {
    id: "44444444-4444-4444-8444-444444444402",
    region: "kerala",
    type: "flood",
    severity: 2,
    source: "weather",
    active: true,
    geojson: {
      type: "Polygon",
      coordinates: [
        [
          [76.33, 10.05],
          [76.37, 10.02],
          [76.33, 9.99],
          [76.29, 10.02],
          [76.33, 10.05],
        ],
      ],
    },
  },
  {
    id: "44444444-4444-4444-8444-444444444403",
    region: "tamil_nadu",
    type: "cyclone_wind",
    severity: 2,
    source: "weather",
    active: true,
    geojson: {
      type: "Polygon",
      coordinates: [
        [
          [80.12, 12.82],
          [80.16, 12.79],
          [80.12, 12.76],
          [80.08, 12.79],
          [80.12, 12.82],
        ],
      ],
    },
  },
];
