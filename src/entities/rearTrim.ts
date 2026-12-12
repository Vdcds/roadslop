import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The rear deck is curved on both axes. Lay the light channels along its
// contour so the lenses still sit flush from the side and in orbit view.
export function addRearTrim(body: THREE.Group) {
  const composite = new THREE.MeshStandardMaterial({
    color: "#121721",
    metalness: 0.38,
    roughness: 0.38,
  });
  const surround = new THREE.MeshPhysicalMaterial({
    color: "#27141a",
    clearcoat: 1,
    metalness: 0.55,
    roughness: 0.21,
  });
  const lens = new THREE.MeshStandardMaterial({
    color: "#850912",
    emissive: "#ff1709",
    roughness: 0.2,
    toneMapped: false,
  });
  const stop = new THREE.MeshBasicMaterial({
    color: "#ff3420",
    toneMapped: false,
  });
  const trim: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const bezels: THREE.BufferGeometry[] = [];
  const channel = (
    start: number,
    end: number,
    side: number,
    height: number,
    depth: number,
  ) => {
    const coords: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= 18; i++) {
      const x = start + ((end - start) * i) / 18;
      const y = 0.797 + 0.032 * x * x;
      const z = 2.432 - 0.069 * x * x - 0.05 * x ** 4;
      const h = height * (1 - 0.45 * x ** 4);
      for (const sign of [-1, 1])
        coords.push(side * x, y + sign * h, z + depth - sign * h * 0.31);
      const j = i * 2;
      if (i) indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(coords, 3),
    );
    if (side < 0) indices.reverse();
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  };
  for (const side of [-1, 1]) {
    bezels.push(channel(0, 1.107, side, 0.055, 0.004));
    lights.push(channel(0.08, 1.06, side, 0.008, 0.009));
    for (let i = 0; i < 11; i++) {
      const x = 0.49 + i * 0.052;
      lights.push(channel(x, x + 0.042, side, 0.024, 0.01));
    }
    for (const x of [0.34, 0.49, 0.63]) {
      const fin = new THREE.BoxGeometry(0.023, 0.116, 0.4);
      fin.rotateX(-0.13).translate(side * x, 0.16, 2.263 - x * x * 0.065);
      trim.push(fin);
    }
    trim.push(
      new THREE.BoxGeometry(0.68, 0.038, 0.22).translate(
        side * 0.34,
        0.137,
        2.317,
      ),
    );
    const reflector = new THREE.BoxGeometry(0.185, 0.023, 0.015);
    reflector.deleteAttribute("uv");
    reflector.rotateY(side * 0.19).translate(side * 1.03, 0.377, 2.364);
    lights.push(reflector);
  }
  // A high mounted stop lamp sits at the trailing edge of the glass.
  const centre = new THREE.Mesh(
    new RoundedBoxGeometry(0.55, 0.022, 0.033, 2, 0.01),
    stop,
  );
  centre.position.set(0, 1.107, 2.224);
  body.add(centre);
  trim.push(
    new THREE.BoxGeometry(0.56, 0.164, 0.068).translate(0, 0.295, 2.407),
  );
  for (const [parts, material] of [
    [trim, composite],
    [lights, lens],
    [bezels, surround],
  ] as const) {
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    if (geometry) body.add(new THREE.Mesh(geometry, material));
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.font = "bold 94px sans-serif";
  const text = "A F T E R G L O W";
  ctx.shadowColor = "#13131b";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 6;
  const chrome = ctx.createLinearGradient(0, 25, 0, 100);
  chrome.addColorStop(0, "#fff");
  chrome.addColorStop(0.5, "#e7e4da");
  chrome.addColorStop(0.56, "#928e84");
  chrome.addColorStop(1, "#fff");
  ctx.fillStyle = chrome;
  ctx.fillText(text, 512, 95);
  const logo = new THREE.CanvasTexture(canvas);
  logo.colorSpace = THREE.SRGBColorSpace;
  logo.anisotropy = 4;
  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.98, 0.1225),
    new THREE.MeshBasicMaterial({
      map: logo,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  badge.position.set(0, 0.615, 2.457);
  body.add(badge);
  return (brake: number, night: boolean) => {
    centre.visible = brake > 0.07;
    lens.emissiveIntensity = (night ? 0.56 : 0.36) + brake * 2.8;
  };
}
