import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const target = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "vad");
const vadDist = dirname(require.resolve("@ricky0123/vad-web"));
const ortDist = dirname(require.resolve("onnxruntime-web/wasm"));

const files = [
  [vadDist, "silero_vad_v5.onnx"],
  [vadDist, "vad.worklet.bundle.min.js"],
  [ortDist, "ort-wasm-simd-threaded.wasm"],
  [ortDist, "ort-wasm-simd-threaded.mjs"],
];

await mkdir(target, { recursive: true });
for (const [dir, name] of files) {
  await copyFile(join(dir, name), join(target, name));
  console.log(`copied ${name}`);
}
