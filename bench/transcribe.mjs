import { chromium } from 'playwright';
import fs from 'node:fs';
const [,, origin, dir, out] = process.argv;
const clips = fs.readdirSync(`${dir}/audio`).filter((f) => f.endsWith('.wav')).sort();
const b = await chromium.launch();
const ctx = await b.newContext();
const p = await ctx.newPage();
await p.goto(origin);
await p.evaluate(async () => {
  const m = await import('/src/audio/vosk.ts');
  window.__t = m.createOfflineTranscriber();
  window.__run = async (b64, words) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const ac = new OfflineAudioContext(1, 1, 16000);
    const buf = await ac.decodeAudioData(bytes.buffer);
    const audio = buf.getChannelData(0);
    const t0 = performance.now();
    const r = await window.__t.transcribe(audio, 16000, words ? { words } : undefined);
    return { text: r.text, ms: Math.round(performance.now() - t0), seconds: +(audio.length / 16000).toFixed(2) };
  };
});
const PHONE_WORDS = ["शून्य", "जीरो", "ज़ीरो", "एक", "दो", "तीन", "चार", "पाँच", "पांच", "छह", "छः", "सात", "आठ", "नौ", "डबल", "ट्रिपल", "मेरा", "नंबर", "है", "मोबाइल"];
const results = [];
const warm = await p.evaluate((w) => window.__run(w), fs.readFileSync(`${dir}/audio/${clips[0]}`).toString('base64'));
console.log('model loaded, warm-up:', JSON.stringify(warm));
let offlineFrom = clips.length - 12;
for (let i = 0; i < clips.length; i++) {
  if (i === offlineFrom) { await ctx.setOffline(true); console.log('--- network OFF from clip', i); }
  const f = clips[i];
  const r = await p.evaluate(([w, words]) => window.__run(w, words), [fs.readFileSync(`${dir}/audio/${f}`).toString('base64'), f.startsWith('phone') ? PHONE_WORDS : null]);
  results.push({ clip: f, offline: i >= offlineFrom, ...r });
}
fs.writeFileSync(out, JSON.stringify(results, null, 1));
const off = results.filter((r) => r.offline);
console.log('transcribed', results.length, 'clips; offline clips with text:', off.filter((r) => r.text.trim()).length, '/', off.length);
console.log('median ms', results.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(results.length / 2)]);
await b.close();
