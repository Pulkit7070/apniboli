import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const name = "vosk-model-small-hi-0.22";
const source = `https://alphacephei.com/vosk/models/${name}.zip`;
const modelsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "models");
const archive = join(modelsDir, `${name}.tar.gz`);

if (existsSync(archive) && !process.argv.includes("--force")) {
  console.log(`${archive} already present`);
  process.exit(0);
}

const work = await mkdtemp(join(tmpdir(), "vosk-"));
try {
  console.log(`downloading ${source}`);
  const response = await fetch(source);
  if (!response.ok) throw new Error(`download failed: ${response.status} ${response.statusText}`);
  const zip = join(work, `${name}.zip`);
  await writeFile(zip, Buffer.from(await response.arrayBuffer()));
  execFileSync("unzip", ["-q", zip, "-d", work], { stdio: "inherit" });
  if (!existsSync(join(work, name, "am", "final.mdl"))) throw new Error(`unexpected archive layout in ${source}`);
  await mkdir(modelsDir, { recursive: true });
  execFileSync("tar", ["-czf", archive, "-C", work, name], { stdio: "inherit", env: { ...process.env, COPYFILE_DISABLE: "1" } });
  console.log(`wrote ${archive}`);
} finally {
  await rm(work, { recursive: true, force: true });
}
