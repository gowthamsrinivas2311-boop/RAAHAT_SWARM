import fs from "fs";
import path from "path";
import * as turf from "@turf/turf";

const outDir = path.join(process.cwd(), "public", "data");
fs.mkdirSync(outDir, { recursive: true });

function roundCoords(coords, precision = 3) {
  if (typeof coords[0] === "number") {
    return coords.map((n) => Number(n.toFixed(precision)));
  }
  return coords.map((c) => roundCoords(c, precision));
}

function simplifyAndRound(geojson, tolerance, precision = 3) {
  const simplified = turf.simplify(geojson, {
    tolerance,
    highQuality: true,
    mutate: false,
  });
  for (const f of simplified.features) {
    if (f.geometry && f.geometry.coordinates) {
      f.geometry.coordinates = roundCoords(f.geometry.coordinates, precision);
    }
  }
  return simplified;
}

async function main() {
  console.log("Fetching DataMeet Survey of India outer boundary...");
  const soiRes = await fetch(
    "https://raw.githubusercontent.com/datameet/maps/master/Country/india-soi.geojson"
  );
  const soiRaw = await soiRes.json();
  const soiOut = simplifyAndRound(soiRaw, 0.02, 3);
  fs.writeFileSync(
    path.join(outDir, "india-boundary.geojson"),
    JSON.stringify(soiOut)
  );
  console.log(
    "india-boundary.geojson size:",
    Math.round(fs.statSync(path.join(outDir, "india-boundary.geojson")).size / 1024),
    "KB"
  );

  console.log("Fetching DataMeet India states...");
  const statesRes = await fetch(
    "https://raw.githubusercontent.com/datameet/maps/master/website/docs/data/geojson/states.geojson"
  );
  const statesRaw = await statesRes.json();
  const statesOut = simplifyAndRound(statesRaw, 0.02, 3);
  fs.writeFileSync(
    path.join(outDir, "india-states.geojson"),
    JSON.stringify(statesOut)
  );
  console.log(
    "india-states.geojson size:",
    Math.round(fs.statSync(path.join(outDir, "india-states.geojson")).size / 1024),
    "KB"
  );

  console.log("Fetching Natural Earth 10m rivers (clipped to India)...");
  const riversRes = await fetch(
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson"
  );
  const riversRaw = await riversRes.json();
  const indiaBox = [68, 7, 98, 37];
  const clippedFeatures = [];
  for (const f of riversRaw.features) {
    if (!f.geometry) continue;
    const rank = f.properties?.scalerank ?? 9;
    if (rank > 7) continue;
    const b = turf.bbox(f);
    if (b[2] < indiaBox[0] || b[0] > indiaBox[2] || b[3] < indiaBox[1] || b[1] > indiaBox[3]) {
      continue;
    }
    const clipped = turf.bboxClip(f, indiaBox);
    if (
      clipped.geometry &&
      clipped.geometry.coordinates &&
      clipped.geometry.coordinates.length > 0
    ) {
      const rawName = f.properties?.name || f.properties?.name_en || "";
      const cleanName =
        rawName === "Ganges"
          ? "Ganga"
          : rawName.replace("Mahäna Nadï", "Mahanadi").replace("Godävari", "Godavari");
      clipped.properties = {
        name: cleanName,
        scalerank: rank,
      };
      clippedFeatures.push(clipped);
    }
  }
  const riversOut = simplifyAndRound(
    { type: "FeatureCollection", features: clippedFeatures },
    0.02,
    3
  );
  fs.writeFileSync(
    path.join(outDir, "india-rivers.geojson"),
    JSON.stringify(riversOut)
  );
  console.log(
    "india-rivers.geojson size:",
    Math.round(fs.statSync(path.join(outDir, "india-rivers.geojson")).size / 1024),
    "KB, features:",
    riversOut.features.length
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
