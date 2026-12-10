export interface IconMappingEntry {
  x: number;
  y: number;
  width: number;
  height: number;
  anchorY: number;
  mask?: boolean;
}

export const ICON_MAPPING: Record<string, IconMappingEntry> = {
  depot: { x: 0, y: 0, width: 64, height: 64, anchorY: 32 },
  center: { x: 64, y: 0, width: 64, height: 64, anchorY: 32 },
  vehicle_idle: { x: 128, y: 0, width: 64, height: 64, anchorY: 32 },
  vehicle_en_route: { x: 192, y: 0, width: 64, height: 64, anchorY: 32 },
  vehicle_delivered: { x: 256, y: 0, width: 64, height: 64, anchorY: 32 },
  hazard_x: { x: 320, y: 0, width: 64, height: 64, anchorY: 32 },
};

let cachedAtlas: string | null = null;

export function getRuntimeIconAtlas(): string {
  if (typeof document === "undefined") return "";
  if (cachedAtlas) return cachedAtlas;

  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const drawOutline = "#0B1220";

  // 1. Depot: Bold Square (#FF8A1F)
  ctx.fillStyle = "#FF8A1F";
  ctx.strokeStyle = drawOutline;
  ctx.lineWidth = 4;
  ctx.fillRect(14, 14, 36, 36);
  ctx.strokeRect(14, 14, 36, 36);

  // 2. Relief Center: Circle (#FFD23F)
  ctx.beginPath();
  ctx.arc(64 + 32, 32, 16, 0, Math.PI * 2);
  ctx.fillStyle = "#FFD23F";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = drawOutline;
  ctx.stroke();

  // Helper for directional arrow (vehicle)
  const drawArrow = (offsetX: number, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(offsetX + 32, 10);
    ctx.lineTo(offsetX + 50, 50);
    ctx.lineTo(offsetX + 32, 41);
    ctx.lineTo(offsetX + 14, 50);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = drawOutline;
    ctx.stroke();
  };

  // 3. Vehicle Idle (#35D07F)
  drawArrow(128, "#35D07F");
  // 4. Vehicle En Route (#3DA5FF)
  drawArrow(192, "#3DA5FF");
  // 5. Vehicle Delivered (#B794F6)
  drawArrow(256, "#B794F6");

  // 6. Hazard Intersection X (#D62828)
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(320 + 18, 18);
  ctx.lineTo(320 + 46, 46);
  ctx.moveTo(320 + 46, 18);
  ctx.lineTo(320 + 18, 46);
  ctx.stroke();

  ctx.strokeStyle = "#D62828";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(320 + 18, 18);
  ctx.lineTo(320 + 46, 46);
  ctx.moveTo(320 + 46, 18);
  ctx.lineTo(320 + 18, 46);
  ctx.stroke();

  cachedAtlas = canvas.toDataURL("image/png");
  return cachedAtlas;
}
