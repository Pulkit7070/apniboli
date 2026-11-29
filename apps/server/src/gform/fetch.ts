import { extractLoadData } from "@apniboli/core";

export type GoogleFormFetch =
  | { readonly ok: true; readonly url: string; readonly data: unknown[] }
  | { readonly ok: false; readonly status: 400 | 422 | 502; readonly error: string };

const allowed = (u: URL) => u.protocol === "https:" && (u.hostname === "forms.gle" || (u.hostname === "docs.google.com" && u.pathname.startsWith("/forms/")));

export async function fetchGoogleForm(link: string, fetcher: typeof fetch = fetch): Promise<GoogleFormFetch> {
  let current: URL;
  try {
    current = new URL(link.trim());
  } catch {
    return { ok: false, status: 400, error: "That is not a valid link." };
  }
  const editor = current.pathname.match(/^\/forms\/d\/([A-Za-z0-9_-]{20,})\/edit/);
  if (editor && current.hostname === "docs.google.com") current = new URL(`https://docs.google.com/forms/d/${editor[1]}/viewform`);
  if (!allowed(current)) return { ok: false, status: 400, error: "Paste a Google Forms link (docs.google.com/forms or forms.gle)." };
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetcher(current.href, { redirect: "manual", headers: { "accept-language": "en-IN,en;q=0.9", "user-agent": "Mozilla/5.0 (compatible; ApniBoli/1.0)" } });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, current);
      if (!allowed(next)) return { ok: false, status: 422, error: "This form asks people to sign in, so Apni Boli cannot read it. Make it public and try again." };
      current = next;
      continue;
    }
    if (!response.ok) return { ok: false, status: 502, error: `Google Forms answered ${response.status}.` };
    const data = extractLoadData(await response.text());
    if (!data) return { ok: false, status: 422, error: "No questions were found. The form may be closed or need sign-in." };
    const match = current.pathname.match(/^\/forms\/d\/e\/([A-Za-z0-9_-]+)\//);
    if (!match) return { ok: false, status: 422, error: "Open the form's public link, not the editor link." };
    return { ok: true, url: `https://docs.google.com/forms/d/e/${match[1]}/viewform`, data };
  }
  return { ok: false, status: 502, error: "Too many redirects." };
}
