import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

const candidates = [
  process.env.APNIBOLI_ENV_FILE,
  resolve(homedir(), ".config/apniboli/.env"),
  resolve(import.meta.dirname, "../../../.env"),
].filter((p): p is string => typeof p === "string");

for (const file of candidates) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export const env = {
  port: Number(process.env.PORT ?? 8787),
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? null,
  sarvamKey: process.env.SARVAM_API_KEY ?? null,
  deepgramKey: process.env.DEEPGRAM_API_KEY ?? null,
};
