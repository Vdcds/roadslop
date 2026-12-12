import * as THREE from "three";
import { random } from "../game/simulation";

// Nested, fluted ridges surround the whole road, including the reverse orbit view.
function ridge(x: number, seed: number, period: number) {
  const i = Math.floor(x),
    f = x - i;
  return THREE.MathUtils.lerp(
    random((i % period) + seed),
    random(((i + 1) % period) + seed),
    f,
  );
}

export function createRanges() {
  const group = new THREE.Group();
  const rows = 18,
    steps = 1280;
  const layers = Array.from({ length: 3 }, (_, layer) => {
    const points = [],
      coords = [],
      indices = [],
      shades = [];
    const seed = 457 * layer;
    for (let i = 0; i <= steps; i++) {
      const t = ((i % steps) / steps) * Math.PI * 2;
      const u = Math.sin(t * 0.5) * 2;
      const x = ((i % steps) / steps) * 42;
      const peak =
        ridge(x, seed, 42) * 0.1 +
        ridge(x * 2, seed, 84) * 0.066 +
        ridge(x * 5, seed, 210) * 0.032 +
        ridge(x * 12, seed, 504) * 0.019 +
        ridge(x * 31, seed, 1302) * 0.011;
      const valley = Math.min(1, Math.abs(Math.sin(t - 0.843)) * 2.75);
      const altitude = (0.033 + layer * 0.067 + peak) * (0.43 + valley * 0.61);
      for (let j = 0; j <= rows; j++) {
        const f = j / rows;
        const cut =
          ridge((x + f * 0.55) * 6, 52, 252) +
          ridge(x * 15 + f * 4, 73, 630) * 0.4;
        const radius = (810 + layer * 338) * (1 - f * (0.12 + cut * 0.18));
        const angle = t + f * 0.03 * Math.sin(u * 24);
        points.push(
          Math.sin(angle) * radius,
          radius * (altitude * (1 - f) - 0.06 * f),
          -Math.cos(angle) * radius,
        );
        const face = 0.51 + cut * 0.42 + random(i * 53 + j) * 0.06;
        shades.push(face, face, face);
        coords.push(x, altitude * (1 - f) - 0.06 * f);
        if (i < steps && j < rows) {
          const a = i * (rows + 1) + j,
            b = a + rows + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(points, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(coords, 2));
    geometry.setIndex(indices);
    const uniforms = {
      tint: { value: new THREE.Color() },
      mist: { value: new THREE.Color() },
      sunset: { value: 1 },
      depth: { value: layer / 2 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexColors: true,
      vertexShader: `
        varying vec2 coord;
        varying vec3 direction;
        varying float face;
        void main(){
          coord=uv;
          direction=position;
          face=color.r;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 coord;
        varying vec3 direction;
        varying float face;
        uniform vec3 tint,mist;
        uniform float sunset,depth;
        float hash(vec2 v) {
          vec3 p=fract(v.xyx*vec3(.1031,.103,.0973));
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float grain(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
        }
        void main(){
          vec2 uv=vec2(coord.x*21.,coord.y*108.);
          uv.x += coord.y*12. + 1.5*grain(uv*.31);
          float detail=grain(uv)*.49+grain(uv*2.5)*.29+grain(uv*7.)*.15+grain(uv*17.)*.07;
          float sunward=max(0.,dot(normalize(direction),normalize(vec3(1.13,.299,-1.))));
          float snow=smoothstep(.292,.351,coord.y+detail*.092+(face-.75)*.08)*depth*depth;
          float air=1.-smoothstep(-.015,.17+depth*.06,coord.y);
          vec3 rock=tint*(face*.87+detail*.44);
          rock=mix(rock,(mist*1.24+vec3(.21,.17,.15)*sunset)*(face*.9+detail*.44),snow*.71);
          vec3 color=mix(rock,mist,air*(.38+depth*.23));
          color+=vec3(.8,.29,.085)*sunset*pow(sunward,23.)*(.24+depth*.54);
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`,
    });
    group.add(new THREE.Mesh(geometry, material));
    return {
      material,
      uniforms,
      geometry,
      dusk: new THREE.Color(["#343c48", "#635766", "#b47f78"][layer]),
    };
  });
  return {
    group,
    update(fog: THREE.Color, dusk: number) {
      layers.forEach(({ uniforms, dusk: tint }, index) => {
        uniforms.tint.value
          .copy(fog)
          .multiplyScalar(0.26 + index * 0.23)
          .lerp(tint, dusk);
        uniforms.mist.value.copy(fog);
        uniforms.sunset.value = dusk;
      });
    },
    dispose() {
      layers.forEach(({ material, geometry }) => {
        material.dispose();
        geometry.dispose();
      });
    },
  };
}
