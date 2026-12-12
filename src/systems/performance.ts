import type { WebGLRenderer } from "three";
import type { Quality } from "../store/game";

export const renderMetrics = {
  fps: 0,
  calls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  pixelRatio: 1,
};
export function createPerformanceController(renderer: WebGLRenderer) {
  let elapsed = 0,
    frames = 0,
    settled = 0,
    ratio = renderer.getPixelRatio();
  return {
    update(dt: number, quality: Quality, adaptive: boolean) {
      elapsed += dt;
      frames++;
      if (elapsed < 2) return;
      const fps = frames / elapsed;
      settled += elapsed;
      const ceiling =
        quality === "High" ? Math.min(window.devicePixelRatio, 1.4) : 1;
      if (!adaptive) ratio = ceiling;
      else if (settled > 4 && fps < 43) ratio = Math.max(0.75, ratio - 0.15);
      else if (settled > 10 && fps > 58) {
        ratio = Math.min(ceiling, ratio + 0.1);
        settled = 0;
      }
      ratio = Math.min(ratio, ceiling);
      if (Math.abs(renderer.getPixelRatio() - ratio) > 0.01)
        renderer.setPixelRatio(ratio);
      Object.assign(renderMetrics, {
        fps: Math.round(fps),
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        pixelRatio: ratio,
      });
      elapsed = 0;
      frames = 0;
    },
  };
}
