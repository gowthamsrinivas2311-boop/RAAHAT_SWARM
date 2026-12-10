import type { Region, ReliefItem } from "@/lib/schemas";
import type { Polygon } from "geojson";
import nationalSeed from "./national-seed.json";

export interface SeedWarehouse {
  id: string;
  name: string;
  state: string;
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
  state: string;
  region: Region;
  lat: number;
  lng: number;
  population_affected: number;
}

export interface SeedVehicle {
  id: string;
  callsign: string;
  state: string;
  region: Region;
  lat: number;
  lng: number;
  status: "idle" | "en_route" | "delivered" | "offline";
  capacity: number;
  bearing: number;
}

export interface SeedHazard {
  id: string;
  region: Region;
  state: string;
  type: string;
  severity: number;
  geojson: Polygon & { track?: number[][]; label?: string };
  source: "weather" | "manual";
  active: boolean;
}

export const SEED_WAREHOUSES = nationalSeed.warehouses as SeedWarehouse[];
export const SEED_INVENTORY = nationalSeed.inventory as SeedInventory[];
export const SEED_RELIEF_CENTERS =
  nationalSeed.relief_centers as SeedReliefCenter[];
export const SEED_VEHICLES = nationalSeed.vehicles as SeedVehicle[];
export const SEED_HAZARDS = nationalSeed.hazards as SeedHazard[];
