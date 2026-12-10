function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrast(fg, bg) {
  const l1 = luminance(hexToRgb(fg));
  const l2 = luminance(hexToRgb(bg));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const pairs = [
  // Light theme
  ["Light ink on panel", "#0F172A", "#FFFFFF"],
  ["Light ink on bg", "#0F172A", "#F4F1EA"],
  ["Light muted on panel", "#4B5565", "#FFFFFF"],
  ["Light muted on raised", "#4B5565", "#F8F6F0"],
  ["Light accent-ink on accent", "#0F172A", "#FF8A1F"],
  ["Light accent-text on panel", "#C2410C", "#FFFFFF"],
  ["Light hazard-ink on hazard", "#FFFFFF", "#D62828"],
  ["Light header white on header", "#FFFFFF", "#0F1B33"],
  // Dark theme
  ["Dark ink on panel", "#F2F5F9", "#11161E"],
  ["Dark ink on bg", "#F2F5F9", "#0A0E14"],
  ["Dark muted on panel", "#A7B2C3", "#11161E"],
  ["Dark muted on raised", "#A7B2C3", "#171E29"],
  ["Dark accent-ink on accent", "#0B1220", "#FF8A1F"],
  ["Dark hazard-ink on hazard", "#0B1220", "#FF4545"],
  ["Dark header text on header", "#F2F5F9", "#070A0F"],
  // Agent badges
  ["DRISHTI badge", "#0B1220", "#FFD23F"],
  ["BHANDAR badge", "#0B1220", "#35D07F"],
  ["MARG badge", "#0B1220", "#3DA5FF"],
  ["DOOT badge", "#0B1220", "#FF5D8F"],
  ["SARATHI badge", "#0B1220", "#B794F6"],
];

let failed = 0;
for (const [label, fg, bg] of pairs) {
  const ratio = contrast(fg, bg);
  const pass = ratio >= 4.5;
  if (!pass) failed += 1;
  console.log(`${pass ? "PASS" : "FAIL"} ${ratio.toFixed(2)}:1 — ${label} (${fg} on ${bg})`);
}

if (failed > 0) {
  process.exit(1);
}
