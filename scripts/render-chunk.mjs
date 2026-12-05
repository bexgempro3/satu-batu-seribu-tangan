#!/usr/bin/env node
/**
 * Render a frame range [startFrame, endFrame) of a Cinecode film into an MP4 chunk
 * using parallel Playwright workers piped directly to FFmpeg.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { loadPlaywright, openFilmPage, parseSize, startServer } from "./_page.mjs";

function parseArgs(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const k = a.slice(2);
        const next = argv[i + 1];
        const isBool = !next || next.startsWith("--");
        flags[k] = isBool ? true : next;
        if (!isBool) i++;
      }
    } else {
      pos.push(a);
    }
  }
  return { flags, pos };
}

async function main() {
  const { flags, pos } = parseArgs(process.argv.slice(2));
  const filmDir = path.resolve(pos[0] || ".");
  const outPath = path.resolve(flags.out || path.join(filmDir, "out/chunk.mp4"));
  const fps = Number(flags.fps || 24);
  const startFrame = Number(flags["start-frame"] ?? 0);
  const endFrame = Number(flags["end-frame"]);
  const reqWorkers = Number(flags.concurrency || flags.workers || 2);
  const crf = String(flags.crf ?? 21);
  const preset = String(flags.preset || "fast");
  const { width, height } = parseSize(flags.size || "1280x720");
  const rawGl = String(flags.angle || flags.gl || "swiftshader");
  const angle = rawGl === "swangle" ? "swiftshader" : rawGl;

  if (!Number.isInteger(startFrame) || !Number.isInteger(endFrame) || endFrame <= startFrame) {
    throw new Error(`Invalid frame range: ${startFrame}..${endFrame}`);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const playwright = loadPlaywright(filmDir);
  const srv = await startServer(filmDir);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cinechunk-"));
  const childProcs = new Set();
  const activePages = new Set();

  const cleanup = () => {
    for (const p of childProcs) {
      try {
        p.kill("SIGKILL");
      } catch {}
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  };
  process.on("exit", cleanup);

  try {
    const chunkFrames = endFrame - startFrame;
    const workers = Math.min(Math.max(1, reqWorkers), chunkFrames);
    const perWorker = Math.ceil(chunkFrames / workers);
    const t0 = Date.now();
    console.log(
      `Rendering frames [${startFrame}, ${endFrame}) (${chunkFrames} frames @ ${fps}fps, ${width}x${height}, angle=${angle}, workers=${workers})`
    );

    let abortErr = null;
    const segFiles = [];

    await Promise.all(
      Array.from({ length: workers }, async (_, w) => {
        const s = startFrame + w * perWorker;
        const e = Math.min(endFrame, s + perWorker);
        if (s >= e) return;

        const segName = `seg_${w}.mp4`;
        segFiles[w] = segName;

        const ctx = await openFilmPage(playwright, srv.url, {
          width,
          height,
          angle,
          quiet: w > 0,
        });
        activePages.add(ctx);

        const ff = spawn(
          "ffmpeg",
          [
            "-y",
            "-loglevel",
            "error",
            "-f",
            "image2pipe",
            "-framerate",
            String(fps),
            "-c:v",
            "mjpeg",
            "-i",
            "-",
            "-c:v",
            "libx264",
            "-preset",
            preset,
            "-crf",
            crf,
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            segName,
          ],
          { cwd: tmpDir, stdio: ["pipe", "inherit", "inherit"] }
        );
        childProcs.add(ff);

        let ffErr = null;
        const closed = new Promise((resolve) => {
          ff.on("error", (err) => {
            ffErr = err;
            resolve(-1);
          });
          ff.on("close", (code) => {
            childProcs.delete(ff);
            resolve(code);
          });
        });
        ff.stdin.on("error", () => {
          ffErr ??= new Error(`ffmpeg stdin closed early in worker ${w}`);
        });

        try {
          for (let f = s; f < e && !ffErr && !abortErr; f++) {
            await ctx.page.evaluate(async (sec) => {
              await window.render(sec);
            }, f / fps);
            if (ctx.getFatal()) {
              abortErr ??= ctx.getFatal();
              break;
            }
            const buf = await ctx.page.screenshot({ type: "jpeg", quality: 95 });
            if (ffErr || abortErr) break;
            if (!ff.stdin.write(buf)) {
              await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), closed]);
            }
            if ((f - s) % 36 === 0 || f === e - 1) {
              const lost = await ctx.glLost();
              if (lost) {
                abortErr ??= new Error(`WebGL context lost (${lost}) in worker ${w} near frame ${f}`);
                break;
              }
              const elapsed = ((Date.now() - t0) / 1000).toFixed(0);
              console.log(`[w${w}] frame ${f} (${f - s + 1}/${e - s}, ${elapsed}s)`);
            }
          }
        } finally {
          ff.stdin.end();
          const code = await closed;
          activePages.delete(ctx);
          await ctx.close();
          if (!abortErr && (ffErr || code !== 0)) {
            abortErr = ffErr || new Error(`ffmpeg exited ${code} in worker ${w}`);
          }
        }
      })
    );

    if (abortErr) throw abortErr;

    const validSegs = segFiles.filter(Boolean);
    if (validSegs.length === 1) {
      fs.copyFileSync(path.join(tmpDir, validSegs[0]), outPath);
    } else {
      const listPath = path.join(tmpDir, "segs.txt");
      fs.writeFileSync(listPath, validSegs.map((s) => `file '${s}'`).join("\n") + "\n");
      execFileSync(
        "ffmpeg",
        ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "segs.txt", "-c", "copy", "-movflags", "+faststart", outPath],
        { cwd: tmpDir, stdio: "inherit" }
      );
    }
    const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
    console.log(`Chunk done -> ${outPath} (${sizeMb} MB, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } finally {
    for (const p of activePages) await p.close();
    await srv.close();
    cleanup();
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
