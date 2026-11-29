import { formResponseRequest } from "@apniboli/core";

export type SubmitResult = { readonly ok: true } | { readonly ok: false; readonly status: 400 | 502; readonly error: string };

export async function submitGoogleForm(prefillUrl: string, fetcher: typeof fetch = fetch): Promise<SubmitResult> {
  const request = formResponseRequest(String(prefillUrl ?? ""));
  if (!request) return { ok: false, status: 400, error: "That is not a pre-filled Google Form link." };
  const response = await fetcher(request.action, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", "accept-language": "en-IN,en;q=0.9", "user-agent": "Mozilla/5.0 (compatible; ApniBoli/1.0)" },
    body: request.body,
  });
  if (response.status !== 200) return { ok: false, status: 502, error: response.status >= 300 && response.status < 400 ? "This form needs sign-in, so it can't be submitted from Apni Boli. Open it and submit there." : response.status === 400 ? "Google Forms refused it because a required answer is missing. Open the form to finish it." : `Google Forms answered ${response.status}. Open the form and submit there.` };
  const html = await response.text();
  if (!/Your response has been recorded|freebirdFormviewerViewResponseConfirmationMessage|आपका जवाब/.test(html)) return { ok: false, status: 502, error: "Google Forms did not confirm the response. A required answer may be missing; open the form to check." };
  return { ok: true };
}
