import fs from "fs";
import path from "path";

// Deterministic UUID builder for stable seeded IDs
function makeUuid(prefix, idx) {
  const p = String(prefix).padStart(8, "0");
  const n = String(idx).padStart(12, "0");
  return `${p}-0000-4000-8000-${n}`;
}

const depots = [
  { name: "Guwahati Central Depot", state: "Assam", region: "northeast", lat: 26.1445, lng: 91.7362, stock: [1200, 900, 450, 600] },
  { name: "Patna Riverfront Depot", state: "Bihar", region: "east", lat: 25.5941, lng: 85.1376, stock: [1400, 1100, 300, 700] },
  { name: "Kolkata Dock Logistics Hub", state: "West Bengal", region: "east", lat: 22.5726, lng: 88.3639, stock: [1600, 1200, 600, 500] },
  { name: "Bhubaneswar Coastal Depot", state: "Odisha", region: "east", lat: 20.2961, lng: 85.8245, stock: [1100, 950, 150, 800] },
  { name: "Vijayawada Basin Depot", state: "Andhra Pradesh", region: "south", lat: 16.5062, lng: 80.6480, stock: [1300, 800, 500, 400] },
  { name: "Hyderabad Deccan Depot", state: "Telangana", region: "south", lat: 17.3850, lng: 78.4867, stock: [900, 1000, 700, 500] },
  { name: "Chennai Red Hills Depot", state: "Tamil Nadu", region: "south", lat: 13.1912, lng: 80.1844, stock: [1500, 800, 600, 750] },
  { name: "Kochi Port Logistics Hub", state: "Kerala", region: "south", lat: 9.9312, lng: 76.2673, stock: [1000, 1100, 500, 400] },
  { name: "Bengaluru South Depot", state: "Karnataka", region: "south", lat: 12.9716, lng: 77.5946, stock: [1200, 900, 650, 550] },
  { name: "Mumbai Harbor Depot", state: "Maharashtra", region: "west", lat: 19.0760, lng: 72.8777, stock: [1800, 1400, 800, 600] },
  { name: "Ahmedabad West Depot", state: "Gujarat", region: "west", lat: 23.0225, lng: 72.5714, stock: [1100, 950, 400, 700] },
  { name: "Lucknow Gomti Depot", state: "Uttar Pradesh", region: "north", lat: 26.8467, lng: 80.9462, stock: [1300, 1200, 500, 900] },
  { name: "Dehradun Valley Depot", state: "Uttarakhand", region: "north", lat: 30.3165, lng: 78.0322, stock: [800, 700, 350, 1100] },
  { name: "Delhi NCR Relief Hub", state: "Delhi", region: "north", lat: 28.6139, lng: 77.2090, stock: [2000, 1600, 900, 1200] },
];

const centerDefs = [
  // Assam (4)
  ["Nalbari Flood Camp", "Assam", "northeast", 26.4457, 91.4414, 1850],
  ["Morigaon Relief Shelter", "Assam", "northeast", 26.2528, 92.3408, 2400],
  ["Barpeta River Camp", "Assam", "northeast", 26.3229, 91.0063, 2100],
  ["Jorhat Valley Shelter", "Assam", "northeast", 26.7509, 94.2037, 1750],
  // Bihar (4)
  ["Darbhanga Flood Shelter", "Bihar", "east", 26.1542, 85.8918, 3200],
  ["Muzaffarpur Relief Camp", "Bihar", "east", 26.1209, 85.3647, 2700],
  ["Supaul Kosi Camp", "Bihar", "east", 26.1235, 86.6033, 2900],
  ["Bhagalpur River Shelter", "Bihar", "east", 25.2425, 86.9842, 2300],
  // West Bengal (4)
  ["Howrah Riverside Camp", "West Bengal", "east", 22.5958, 88.2636, 2100],
  ["Sundarbans Canning Hub", "West Bengal", "east", 22.3106, 88.6579, 3400],
  ["Malda Basin Shelter", "West Bengal", "east", 25.0108, 88.1411, 2500],
  ["Medinipur Coastal Camp", "West Bengal", "east", 22.4257, 87.3199, 1900],
  // Odisha (4)
  ["Puri Cyclone Shelter", "Odisha", "east", 19.8135, 85.8312, 3100],
  ["Ganjam Berhampur Camp", "Odisha", "east", 19.3150, 84.7941, 2800],
  ["Balasore Coastal Hub", "Odisha", "east", 21.4934, 86.9135, 2200],
  ["Cuttack Delta Shelter", "Odisha", "east", 20.4625, 85.8830, 2600],
  // Andhra Pradesh (4)
  ["Guntur Basin Camp", "Andhra Pradesh", "south", 16.3067, 80.4365, 1950],
  ["Kakinada Coastal Shelter", "Andhra Pradesh", "south", 16.9891, 82.2475, 2400],
  ["Nellore Flood Camp", "Andhra Pradesh", "south", 14.4426, 79.9865, 2100],
  ["Rajahmundry Delta Hub", "Andhra Pradesh", "south", 17.0005, 81.8040, 2300],
  // Telangana (4)
  ["Warangal Relief Shelter", "Telangana", "south", 17.9689, 79.5941, 1600],
  ["Khammam Godavari Camp", "Telangana", "south", 17.2473, 80.1514, 1850],
  ["Nizamabad Basin Hub", "Telangana", "south", 18.6725, 78.0941, 1500],
  ["Nalgonda Relief Camp", "Telangana", "south", 17.0575, 79.2690, 1400],
  // Tamil Nadu (4)
  ["Tambaram Shelter Hub", "Tamil Nadu", "south", 12.9249, 80.1000, 1950],
  ["Cuddalore Coastal Camp", "Tamil Nadu", "south", 11.7480, 79.7714, 2700],
  ["Nagapattinam Delta Camp", "Tamil Nadu", "south", 10.7672, 79.8449, 2500],
  ["Thoothukudi Harbor Hub", "Tamil Nadu", "south", 8.7642, 78.1348, 1900],
  // Kerala (4)
  ["Aluva Riverside Camp", "Kerala", "south", 10.1004, 76.3570, 1600],
  ["Kuttanad Alappuzha Center", "Kerala", "south", 9.4981, 76.3388, 2300],
  ["Thrissur Basin Shelter", "Kerala", "south", 10.5276, 76.2144, 1750],
  ["Idukki Highland Camp", "Kerala", "south", 9.8494, 76.9809, 1400],
  // Karnataka (4)
  ["Mangaluru Coastal Hub", "Karnataka", "south", 12.9141, 74.8560, 2000],
  ["Kodagu Hill Shelter", "Karnataka", "south", 12.3375, 75.8069, 1300],
  ["Belagavi Flood Camp", "Karnataka", "south", 15.8497, 74.4977, 1900],
  ["Mysuru South Shelter", "Karnataka", "south", 12.2958, 76.6394, 1500],
  // Maharashtra (4)
  ["Thane Creek Camp", "Maharashtra", "west", 19.2183, 72.9781, 2600],
  ["Kolhapur Basin Shelter", "Maharashtra", "west", 16.7050, 74.2433, 2200],
  ["Ratnagiri Coastal Camp", "Maharashtra", "west", 16.9902, 73.3120, 1800],
  ["Pune Mula Shelter", "Maharashtra", "west", 18.5204, 73.8567, 1700],
  // Gujarat (4)
  ["Surat Tapi Shelter", "Gujarat", "west", 21.1702, 72.8311, 2400],
  ["Vadodara Flood Camp", "Gujarat", "west", 22.3072, 73.1812, 1950],
  ["Porbandar Coastal Hub", "Gujarat", "west", 21.6417, 69.6293, 2100],
  ["Bhuj Kutch Shelter", "Gujarat", "west", 23.2420, 69.6669, 1650],
  // Uttar Pradesh (4)
  ["Gorakhpur Rapti Camp", "Uttar Pradesh", "north", 26.7606, 83.3732, 3100],
  ["Varanasi Ghat Shelter", "Uttar Pradesh", "north", 25.3176, 82.9739, 2500],
  ["Prayagraj Confluence Camp", "Uttar Pradesh", "north", 25.4358, 81.8463, 2700],
  ["Bahraich Basin Hub", "Uttar Pradesh", "north", 27.5706, 81.5977, 2300],
  // Uttarakhand (4)
  ["Haridwar Flood Shelter", "Uttarakhand", "north", 29.9457, 78.1642, 1800],
  ["Rishikesh Valley Camp", "Uttarakhand", "north", 30.0869, 78.2676, 1500],
  ["Chamoli Mountain Hub", "Uttarakhand", "north", 30.4027, 79.3210, 1200],
  ["Haldwani Foothill Camp", "Uttarakhand", "north", 29.2183, 79.5130, 1650],
  // Himachal Pradesh (4)
  ["Mandi Beas Shelter", "Himachal Pradesh", "north", 31.7088, 76.9320, 1450],
  ["Kullu Valley Camp", "Himachal Pradesh", "north", 31.9579, 77.1095, 1300],
  ["Shimla Ridge Relief Hub", "Himachal Pradesh", "north", 31.1048, 77.1734, 1400],
  ["Kangra Basin Shelter", "Himachal Pradesh", "north", 32.0998, 76.2691, 1550],
  // Delhi (4)
  ["Yamuna Khadar Camp", "Delhi", "north", 28.6508, 77.2674, 2900],
  ["Shahdara East Shelter", "Delhi", "north", 28.6731, 77.2896, 2400],
  ["Najafgarh Basin Camp", "Delhi", "north", 28.6092, 76.9798, 1900],
  ["Wazirabad River Hub", "Delhi", "north", 28.7235, 77.2248, 2100],
];

const warehouses = depots.map((d, i) => ({
  id: makeUuid(11111111, i + 1),
  name: d.name,
  state: d.state,
  region: d.region,
  lat: d.lat,
  lng: d.lng,
}));

const items = ["water_kits", "food_packs", "medical_kits", "blankets"];
const inventory = [];
depots.forEach((d, i) => {
  const whId = makeUuid(11111111, i + 1);
  items.forEach((item, j) => {
    inventory.push({
      warehouse_id: whId,
      item,
      qty: d.stock[j],
    });
  });
});

const relief_centers = centerDefs.map((c, i) => ({
  id: makeUuid(22222222, i + 1),
  name: c[0],
  state: c[1],
  region: c[2],
  lat: c[3],
  lng: c[4],
  population_affected: c[5],
}));

const stateCodes = {
  Assam: "ASM",
  Bihar: "BIH",
  "West Bengal": "WBG",
  Odisha: "ODI",
  "Andhra Pradesh": "APR",
  Telangana: "TEL",
  "Tamil Nadu": "TND",
  Kerala: "KER",
  Karnataka: "KAR",
  Maharashtra: "MAH",
  Gujarat: "GUJ",
  "Uttar Pradesh": "UPR",
  Uttarakhand: "UKD",
  Delhi: "DEL",
};

const vehicles = [];
let vIdx = 1;
depots.forEach((d, i) => {
  const code = stateCodes[d.state] || "IND";
  // 2 vehicles per depot = 28 vehicles, plus 2 extra at Delhi/Mumbai = 30 total
  const count = i === 9 || i === 13 ? 3 : 2;
  for (let k = 0; k < count; k++) {
    const offsetLat = k === 0 ? 0.015 : k === 1 ? -0.014 : 0.025;
    const offsetLng = k === 0 ? -0.02 : k === 1 ? 0.022 : 0.012;
    vehicles.push({
      id: makeUuid(33333333, vIdx),
      callsign: `${code}-0${k + 1}`,
      state: d.state,
      region: d.region,
      lat: Number((d.lat + offsetLat).toFixed(4)),
      lng: Number((d.lng + offsetLng).toFixed(4)),
      status: "idle",
      capacity: k === 0 ? 550 : k === 1 ? 850 : 1000,
      bearing: (k * 120 + i * 25) % 360,
    });
    vIdx += 1;
  }
});

const hazards = [
  {
    id: makeUuid(44444444, 1),
    region: "northeast",
    state: "Assam",
    type: "flood",
    severity: 2,
    source: "weather",
    active: true,
    geojson: {
      type: "Polygon",
      coordinates: [[[91.65, 26.31], [91.69, 26.28], [91.65, 26.25], [91.61, 26.28], [91.65, 26.31]]],
    },
  },
  {
    id: makeUuid(44444444, 2),
    region: "south",
    state: "Kerala",
    type: "flood",
    severity: 2,
    source: "weather",
    active: true,
    geojson: {
      type: "Polygon",
      coordinates: [[[76.33, 10.05], [76.37, 10.02], [76.33, 9.99], [76.29, 10.02], [76.33, 10.05]]],
    },
  },
  {
    id: makeUuid(44444444, 3),
    region: "east",
    state: "Odisha",
    type: "cyclone",
    severity: 3,
    source: "weather",
    active: true,
    geojson: {
      type: "Polygon",
      coordinates: [[[86.4, 19.6], [85.8, 19.95], [85.3, 19.7], [85.6, 19.2], [86.4, 19.6]]],
      track: [[87.6, 18.2], [86.8, 18.9], [86.1, 19.45], [85.65, 19.75]],
      label: "SAMPLE CYCLONE BAY-01",
    },
  },
];

const out = { warehouses, inventory, relief_centers, vehicles, hazards };
fs.writeFileSync(
  path.join(process.cwd(), "src", "data", "national-seed.json"),
  JSON.stringify(out, null, 2)
);
console.log(
  `Wrote national-seed.json: ${warehouses.length} depots, ${relief_centers.length} centers, ${vehicles.length} vehicles, ${inventory.length} inventory rows`
);
