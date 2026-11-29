import { Hono } from "hono";
import { fetchGoogleForm } from "./fetch";
import { submitGoogleForm } from "./submit";

export const gformRoute = new Hono().get("/gform", async (c) => {
  const result = await fetchGoogleForm(c.req.query("url") ?? "");
  if (!result.ok) return c.json({ error: result.error }, result.status);
  return c.json({ url: result.url, data: result.data });
}).post("/gsubmit", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const result = await submitGoogleForm(typeof body?.url === "string" ? body.url : "");
  if (!result.ok) return c.json({ error: result.error }, result.status);
  return c.json({ submitted: true });
});
