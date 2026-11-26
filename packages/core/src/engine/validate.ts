import type { FieldDef, FieldValue } from "../contracts";

export type Checked = { readonly ok: true; readonly value: FieldValue } | { readonly ok: false; readonly reason: string };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const fail = (reason: string): Checked => ({ ok: false, reason });

function dayNumber(iso: string): number | null {
  const m = ISO_DATE.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return t;
}

function tenMonthsBefore(today: number): number {
  const d = new Date(today);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 10, d.getUTCDate());
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

export function validate(def: FieldDef, value: FieldValue, today: string): Checked {
  if (value.kind !== def.kind) return fail("यह जवाब इस सवाल से मेल नहीं खाता।");
  switch (value.kind) {
    case "text": {
      const text = value.value.trim().replace(/\s+/g, " ");
      return text ? { ok: true, value: { kind: "text", value: text } } : fail("जवाब सुनाई नहीं दिया।");
    }
    case "number": {
      const n = value.value;
      if (!Number.isFinite(n)) return fail("संख्या समझ नहीं आई।");
      if ((def.min !== undefined && n < def.min) || (def.max !== undefined && n > def.max)) {
        return fail(`यह संख्या ${def.min ?? 0} से ${def.max ?? n} के बीच होनी चाहिए।`);
      }
      return { ok: true, value };
    }
    case "phone": {
      const phone = normalizePhone(value.value);
      return /^[6-9]\d{9}$/.test(phone)
        ? { ok: true, value: { kind: "phone", value: phone } }
        : fail("मोबाइल नंबर दस अंकों का होता है और 6, 7, 8 या 9 से शुरू होता है।");
    }
    case "date": {
      const day = dayNumber(value.value);
      if (day === null) return fail("तारीख़ समझ नहीं आई।");
      const now = dayNumber(today.slice(0, 10));
      if (now !== null && day > now) return fail("यह तारीख़ आगे की है।");
      if (def.id === "lmp_date" && now !== null && day < tenMonthsBefore(now)) return fail("यह तारीख़ दस महीने से ज़्यादा पुरानी है।");
      return { ok: true, value };
    }
    case "yes_no":
      return { ok: true, value };
    case "choice":
      return def.options?.some((o) => o.id === value.value) ? { ok: true, value } : fail("यह विकल्प सूची में नहीं है।");
    case "multi_choice": {
      const ids = [...new Set(value.value)];
      if (ids.length === 0) return fail("कम से कम एक जवाब बताइए।");
      if (!ids.every((id) => def.options?.some((o) => o.id === id))) return fail("यह विकल्प सूची में नहीं है।");
      const exclusive = ids.length > 1 ? ids.filter((id) => id !== "none") : ids;
      return { ok: true, value: { kind: "multi_choice", value: exclusive } };
    }
  }
}
