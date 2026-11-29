import { describe, expect, it } from "vitest";
import { submitGoogleForm } from "./submit";

const link = "https://docs.google.com/forms/d/e/1FAIpQLSdTestIdentifier00000/viewform?usp=pp_url&entry.1=Ramesh";

describe("submitGoogleForm", () => {
  it("posts the answers and accepts Google's confirmation", async () => {
    let seen: { url: string; body: unknown } | null = null;
    const result = await submitGoogleForm(link, async (url, init) => { seen = { url: String(url), body: init?.body }; return new Response("<div>Your response has been recorded.</div>"); });
    expect(result).toEqual({ ok: true });
    expect(seen).toEqual({ url: "https://docs.google.com/forms/d/e/1FAIpQLSdTestIdentifier00000/formResponse", body: "entry.1=Ramesh" });
  });
  it("reports a form that did not confirm", async () => {
    expect(await submitGoogleForm(link, async () => new Response("<div>This is a required question</div>"))).toMatchObject({ ok: false, status: 502 });
  });
  it("refuses other links without posting", async () => {
    let called = false;
    expect(await submitGoogleForm("https://example.com/x", async () => { called = true; return new Response(""); })).toMatchObject({ ok: false, status: 400 });
    expect(called).toBe(false);
  });
});
