import { serveStatic } from "@hono/node-server/serve-static";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { env } from "./env";
import { app } from "./app";

if (process.env.NODE_ENV === "production") {
  const root = fileURLToPath(new URL("../../web/dist/", import.meta.url));
  app.get("*", serveStatic({ root }));
}

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`apniboli server on http://localhost:${info.port}`);
});
