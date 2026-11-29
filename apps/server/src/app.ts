import { Hono } from "hono";
import { API } from "@apniboli/core";
import { extractRoute } from "./extract/route";
import { speechRoute } from "./speech/route";
import { recordsRoute } from "./records/route";
import { gformRoute } from "./gform/route";

export const app = new Hono();

app.get(API.health, (c) => c.json({ ok: true }));
app.route("/api", extractRoute);
app.route("/api", speechRoute);
app.route("/api", recordsRoute);
app.route("/api", gformRoute);
