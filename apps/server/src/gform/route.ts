import { Hono } from "hono";
import { fetchGoogleForm } from "./fetch";

export const gformRoute = new Hono().get("/gform", async (c) => {
  const result = await fetchGoogleForm(c.req.query("url") ?? "");
  if (!result.ok) return c.json({ error: result.error }, result.status);
  return c.json({ url: result.url, data: result.data });
});
