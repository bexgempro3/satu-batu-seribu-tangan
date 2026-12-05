import { DUR } from "./utils.js";
import { createTextures } from "./textures.js";
import { createWorld3D } from "./world3d.js";
import { createPainter2D } from "./painter2d.js";
import { createTimeline } from "./timeline.js";

async function boot() {
  // Ensure self-hosted Cinzel font finishes loading before rendering any frame
  try {
    await document.fonts.ready;
    await document.fonts.load('600 32px "Cinzel"');
  } catch {
    // Fallback cleanly to Georgia serif if font load unavailable
  }

  const glCanvas = document.getElementById("gl");
  const paintCanvas = document.getElementById("paint");

  const textures = createTextures();
  const world = createWorld3D(glCanvas, textures);
  const painter = createPainter2D(paintCanvas, textures);
  const timeline = createTimeline(world, painter, textures);

  // Expose Cinecode contract
  window.DUR = DUR;
  window.render = (t) => {
    timeline.renderAt(t);
  };

  // Warm up first frame cleanly (compiles GLSL shaders once)
  timeline.renderAt(0);
  window.READY = true;
}

boot().catch((err) => {
  console.error("Boot failed:", err);
  throw err;
});
