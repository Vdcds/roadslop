import { random, terrainY } from "../game/simulation";

export const zones = [
  { name: "Mountain pass", trees: 0.75, hills: 1, lake: 0, homes: 0 },
  { name: "Blackpine forest", trees: 1.6, hills: 0.35, lake: 0, homes: 0 },
  { name: "Open countryside", trees: 0.3, hills: 0.22, lake: 0, homes: 0.2 },
  { name: "Lake Solace", trees: 0.75, hills: 0.5, lake: 1, homes: 0 },
  { name: "Highland bends", trees: 0.65, hills: 0.8, lake: 0, homes: 0 },
  { name: "Valley outskirts", trees: 0.4, hills: 0.2, lake: 0, homes: 1 },
];
export function zoneAt(s: number) {
  const distance = Math.max(0, s);
  const index = Math.floor(distance / 1200) % zones.length;
  const next = (index + 1) % zones.length;
  const fraction = (distance % 1200) / 1200;
  const transition = Math.max(0, Math.min(1, (fraction - 0.78) / 0.22));
  const blend = transition * transition * (3 - 2 * transition);
  const from = zones[index],
    to = zones[next];
  return {
    name: blend > 0.5 ? to.name : from.name,
    trees: from.trees + (to.trees - from.trees) * blend,
    hills: from.hills + (to.hills - from.hills) * blend,
    lake: from.lake + (to.lake - from.lake) * blend,
    homes: from.homes + (to.homes - from.homes) * blend,
  };
}
export function landscapeHeight(s: number, offset: number) {
  const zone = zoneAt(s);
  const edge = Math.max(0, Math.abs(offset) - 11);
  const rise = 1 - Math.exp(-edge / 50);
  const rolling =
    (Math.sin(s / 71 + offset / 48) * 3 + Math.sin(s / 167 - offset / 63) * 5) *
    rise;
  const peaks = Math.pow(
    Math.abs(
      Math.sin(s / 230 + offset / 137) * Math.cos(s / 370 - offset / 84),
    ),
    1.6,
  );
  const mountain = Math.max(0, edge - 38) * zone.hills * peaks * 0.25;
  const shore = offset < -18 ? Math.min(1, (-offset - 18) / 25) * zone.lake : 0;
  return terrainY(s) - 0.16 + (rolling + mountain) * (1 - shore) - shore * 5;
}

export function pineGeometryData(seed: number) {
  const vertices: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    uvs: number[] = [];
  // Whorls spiral up the leader. Each branch has two tilted sprays sharing a spine.
  for (let tier = 0; tier < 13; tier++) {
    const f = tier / 12;
    const count = 13 - Math.floor(f * 3);
    for (let j = 0; j < count; j++) {
      const k = seed + tier * 41 + j * 3;
      const angle = (j / count) * Math.PI * 2 + tier * 2.4 + random(k) * 0.38;
      const height = 2.83 + f * 8.6 + random(k + 1) * 0.6;
      const length =
        (0.66 + 3.03 * (1 - f) ** 0.7) * (0.75 + random(k + 2) * 0.42);
      const droop = length * (0.26 + random(k + 4) * 0.35) - f * 0.29;
      const width = length * (0.34 + random(k + 8) * 0.16);
      const c = Math.cos(angle),
        s = Math.sin(angle);
      for (const wing of [-1, 1]) {
        const base = vertices.length / 3;
        for (const v of [0, 0.52, 1]) {
          for (const u of [0, 1]) {
            const cross = u * wing * width;
            const radial = v * length;
            vertices.push(
              c * radial - s * cross,
              height -
                droop * v -
                Math.sin(v * Math.PI) * length * 0.12 -
                u * width * (0.33 + random(k + 7) * 0.48),
              s * radial + c * cross,
            );
            uvs.push(0.137 + wing * u * (0.058 + 0.034 * v), 0.625 + v * 0.34);
            const shade =
              (0.43 + 0.38 * v + 0.25 * f) * (0.74 + random(k + 14) * 0.39);
            colors.push(shade * 0.89, shade, shade * 0.92);
          }
        }
        for (const b of [base, base + 2])
          indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
  }
  return { vertices, indices, colors, uvs };
}
