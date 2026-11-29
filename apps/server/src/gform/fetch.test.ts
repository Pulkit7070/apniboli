import { describe, expect, it } from "vitest";
import { fetchGoogleForm } from "./fetch";

const page = (body: string, init: ResponseInit = {}) => new Response(body, init);

describe("fetchGoogleForm", () => {
  it("rejects links that are not Google Forms without fetching", async () => {
    let called = false;
    const result = await fetchGoogleForm("https://example.com/forms/d/e/abc/viewform", async () => { called = true; return page(""); });
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(called).toBe(false);
  });
  it("follows a forms.gle redirect and reads the form data", async () => {
    const seen: string[] = [];
    const result = await fetchGoogleForm("https://forms.gle/abc123", async (url) => {
      seen.push(String(url));
      if (String(url).includes("forms.gle")) return page("", { status: 302, headers: { location: "https://docs.google.com/forms/d/e/1FAIpQLSdTestIdentifier00000/viewform?usp=send_form" } });
      return page('<script>var FB_PUBLIC_LOAD_DATA_ = [null,["",[]],"/forms","T"];</script>');
    });
    expect(result).toEqual({ ok: true, url: "https://docs.google.com/forms/d/e/1FAIpQLSdTestIdentifier00000/viewform", data: [null, ["", []], "/forms", "T"] });
    expect(seen).toHaveLength(2);
  });
  it("refuses to follow a redirect to sign-in", async () => {
    const result = await fetchGoogleForm("https://docs.google.com/forms/d/e/1FAIpQLSdTestIdentifier00000/viewform", async () =>
      page("", { status: 302, headers: { location: "https://accounts.google.com/ServiceLogin" } }));
    expect(result).toMatchObject({ ok: false, status: 422 });
  });
});

describe("editor links", () => {
  it("opens the public view for an editor link", async () => {
    const seen: string[] = [];
    await fetchGoogleForm("https://docs.google.com/forms/d/1zlZLHJDP84sppgi8S_U1cJ5B4PreFBAMjNAzZlk-mnk/edit", async (url) => { seen.push(String(url)); return new Response("no data"); });
    expect(seen[0]).toBe("https://docs.google.com/forms/d/1zlZLHJDP84sppgi8S_U1cJ5B4PreFBAMjNAzZlk-mnk/viewform");
  });
});
