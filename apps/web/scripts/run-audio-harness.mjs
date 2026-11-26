import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [wav, query = "mode=listen&seconds=20", origin = "http://localhost:5173"] = process.argv.slice(2);
if (!wav || !process.env.CHROME_PATH) {
  console.error("usage: CHROME_PATH=<chrome> node run-audio-harness.mjs <clip.wav> [query] [origin]");
  process.exit(2);
}

const profile = await mkdtemp(join(tmpdir(), "apniboli-chrome-"));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(
  process.env.CHROME_PATH,
  [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    ...(process.env.HEADFUL ? [] : ["--headless=new"]),
    "--no-first-run",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    ...(wav === "none" ? [] : [`--use-file-for-fake-audio-capture=${resolve(wav)}${process.env.LOOP ? "" : "%noloop"}`]),
    "--autoplay-policy=no-user-gesture-required",
    "--disable-features=AudioServiceSandbox",
    ...(process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(" ") : []),
    "about:blank",
  ],
  { stdio: process.env.CHROME_LOG ? "inherit" : "ignore" },
);

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function target() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((entry) => entry.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error("chrome did not expose a page target");
}

try {
  const socket = new WebSocket(await target());
  await new Promise((done) => socket.addEventListener("open", done, { once: true }));
  let nextId = 1;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    } else if (message.method === "Runtime.consoleAPICalled") {
      const text = message.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" ");
      console.error(`[console.${message.params.type}] ${text}`);
    } else if (message.method === "Network.requestWillBeSent") {
      console.error(`[request] ${message.params.request.url.slice(0, 160)}`);
    } else if (message.method === "Runtime.exceptionThrown") {
      console.error(`[exception] ${message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text}`);
    }
  });
  const send = (method, params = {}) =>
    new Promise((done) => {
      const id = nextId++;
      pending.set(id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send("Runtime.enable");
  if (process.env.LOG_REQUESTS) await send("Network.enable");
  if (process.env.OFFLINE_AFTER_MS) {
    await send("Network.enable");
    setTimeout(() => {
      void send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    }, Number(process.env.OFFLINE_AFTER_MS));
  }
  await send("Page.navigate", { url: `${origin}/src/audio/harness/index.html?auto=1&${query}` });
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    await sleep(500);
    const reply = await send("Runtime.evaluate", { expression: "JSON.stringify(window.__result ?? null)", returnByValue: true });
    const value = reply.result?.result?.value;
    if (value && value !== "null") {
      console.log(JSON.stringify(JSON.parse(value), null, 2));
      break;
    }
  }
  socket.close();
} finally {
  chrome.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true });
}
