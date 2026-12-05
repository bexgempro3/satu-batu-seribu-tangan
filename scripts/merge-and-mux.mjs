#!/usr/bin/env node
/**
 * Concatenate chunk_*.mp4 files, apply two-pass EBU R128 loudnorm to audio/mix.wav,
 * mux into out/film.mp4, and verify streams, blank frames, and loudness.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync, spawn } from "node:child_process";

function runFfmpegCapture(args) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    p.stderr.on("data", (d) => (stderr += d.toString("utf8")));
    p.on("error", reject);
    p.on("close", (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited ${code}:\n${stderr.slice(-1000)}`));
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const getFlag = (name, def) => {
    const i = args.indexOf(`--${name}`);
    return i !== -1 && args[i + 1] ? args[i + 1] : def;
  };
  const chunksDir = path.resolve(getFlag("chunks-dir", "chunks"));
  const audioPath = path.resolve(getFlag("audio", "audio/mix.wav"));
  const outPath = path.resolve(getFlag("out", "out/film.mp4"));
  const lufs = Number(getFlag("lufs", "-14"));

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const files = fs
    .readdirSync(chunksDir)
    .filter((f) => /^chunk_\d+\.mp4$/.test(f))
    .sort((a, b) => a.localeCompare(b));

  if (!files.length) throw new Error(`No chunk_*.mp4 files found in ${chunksDir}`);
  console.log(`Found ${files.length} chunks:`, files.join(", "));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cinemerge-"));
  const listPath = path.join(tmpDir, "list.txt");
  fs.writeFileSync(
    listPath,
    files.map((f) => `file '${path.join(chunksDir, f).replace(/'/g, "'\\''")}'`).join("\n") + "\n"
  );

  const videoOnly = path.join(tmpDir, "video.mp4");
  execFileSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", "-movflags", "+faststart", videoOnly],
    { stdio: "inherit" }
  );

  let af = "aformat=sample_rates=48000:channel_layouts=stereo,apad";
  const measureStderr = await runFfmpegCapture([
    "-hide_banner",
    "-i",
    audioPath,
    "-af",
    `loudnorm=I=${lufs}:TP=-1.0:LRA=11:print_format=json`,
    "-f",
    "null",
    "-",
  ]);
  const match = measureStderr.match(/\{\s*"input_i"[\s\S]*?\}/);
  if (match) {
    const m = JSON.parse(match[0]);
    if (Number.isFinite(Number(m.input_i)) && Number(m.input_i) > -70) {
      af =
        `loudnorm=I=${lufs}:TP=-1.0:LRA=11:linear=true` +
        `:measured_I=${m.input_i}:measured_TP=${m.input_tp}` +
        `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}` +
        `:offset=${m.target_offset},aformat=sample_rates=48000:channel_layouts=stereo,apad`;
    }
  }

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-i",
      videoOnly,
      "-i",
      audioPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-af",
      af,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-shortest",
      "-movflags",
      "+faststart",
      outPath,
    ],
    { stdio: "inherit" }
  );

  console.log("\n=== FFPROBE STREAM CHECK ===");
  execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration,size",
      "-show_entries",
      "stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt,sample_rate,channels",
      "-of",
      "json",
      outPath,
    ],
    { stdio: "inherit" }
  );

  console.log("\n=== BLACKDETECT & EBUR128 CHECK ===");
  const checkStderr = await runFfmpegCapture([
    "-i",
    outPath,
    "-vf",
    "blackdetect=d=0.5:pix_th=0.05",
    "-af",
    "volumedetect,ebur128=framelog=quiet",
    "-f",
    "null",
    "-",
  ]);
  for (const line of checkStderr.split("\n")) {
    if (/black_start|max_volume|mean_volume|^\s*I:|^\s*Peak:|^\s*LRA:/.test(line)) {
      console.log(line);
    }
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
  const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
  console.log(`\nFinal film ready: ${outPath} (${sizeMb} MB)`);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
