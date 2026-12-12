import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createAtmosphere } from "../src/environment/atmosphere";
import {
  landscapeHeight,
  pineGeometryData,
  zoneAt,
} from "../src/environment/zones";
import { terrainY } from "../src/game/simulation";

test("atmosphere construction stays inside its owned group and clear weather has no rain", () => {
  const scene = new THREE.Scene();
  const atmosphere = createAtmosphere(scene);
  assert.equal(
    scene.children.length,
    0,
    "An abandoned React render must not leave atmospheric objects in the scene",
  );
  scene.add(atmosphere.group);
  atmosphere.update(0.05, "Golden hour", true);
  const rain = atmosphere.group.children.find(
    (object) => object instanceof THREE.LineSegments,
  );
  assert.ok(rain instanceof THREE.LineSegments);
  assert.equal(rain.visible, false);
  for (let frame = 0; frame < 200; frame++)
    atmosphere.update(0.05, "Light rain", true);
  assert.equal(rain.visible, true);
  for (let frame = 0; frame < 300; frame++)
    atmosphere.update(0.05, "Golden hour", true);
  assert.equal(rain.visible, false);
  atmosphere.dispose();
  assert.equal(scene.children.length, 0);
});

test("scenery zones blend at boundaries and terrain meets the road continuously", () => {
  for (let zone = 0; zone < 12; zone++) {
    const s = zone * 1200;
    assert.ok(
      Math.abs(
        landscapeHeight(s - 0.001, 80) - landscapeHeight(s + 0.001, 80),
      ) < 0.01,
    );
    assert.equal(landscapeHeight(s, 9), terrainY(s) - 0.16);
  }
  assert.equal(zoneAt(4000).name, "Lake Solace");
  assert.ok(landscapeHeight(4000, -80) < terrainY(4000) - 4);
});

test("pine sprays use valid triangles and stay inside the twig texture", () => {
  const pine = pineGeometryData(12);
  const vertexCount = pine.vertices.length / 3;
  assert.equal(pine.colors.length, pine.vertices.length);
  assert.equal(pine.uvs.length, vertexCount * 2);
  assert.ok(pine.vertices.every(Number.isFinite));
  assert.ok(pine.indices.every((index) => index >= 0 && index < vertexCount));
  assert.equal(pine.indices.length % 3, 0);
  for (let i = 0; i < pine.uvs.length; i += 2) {
    assert.ok(pine.uvs[i] > 0.04 && pine.uvs[i] < 0.23);
    assert.ok(pine.uvs[i + 1] > 0.6 && pine.uvs[i + 1] < 0.98);
  }
  assert.deepEqual(pine, pineGeometryData(12));
  assert.notDeepEqual(pine.vertices, pineGeometryData(46).vertices);
});
