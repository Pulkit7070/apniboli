export interface IdCardRead {
  readonly name: string | null;
  readonly dob: string | null;
  readonly age: number | null;
  readonly gender: "Male" | "Female" | null;
  readonly sawIdNumber: boolean;
}

const SKIP = /government|india|भारत|सरकार|dob|birth|जन्म|male|female|पुरुष|महिला|aadhaar|आधार|address|पता|vid|year|issue|download|enrol|help|www|uidai|mera|मेरा|पहचान|identity/i;

function ageOn(dob: string, now: Date): number {
  const [y, m, d] = dob.split("-").map(Number) as [number, number, number];
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}

export function parseIdCard(text: string, now: Date = new Date()): IdCardRead {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/[|_~`]+/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  const all = lines.join("\n");
  const dobMatch = all.match(/(?:DOB|D\.O\.B|Date of Birth|जन्म तिथि|जन्म)[^0-9]{0,12}(\d{2})[/\-.](\d{2})[/\-.](\d{4})/i) ?? all.match(/(?<!\d)(\d{2})[/\-.](\d{2})[/\-.](19\d{2}|20\d{2})(?!\d)/);
  let dob: string | null = null;
  if (dobMatch) {
    const [d, m, y] = [Number(dobMatch[1]), Number(dobMatch[2]), Number(dobMatch[3])];
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && date.getTime() < now.getTime()) dob = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const gender = /\b(female)\b|महिला|स्त्री/i.test(all) ? "Female" : /\b(male)\b|पुरुष/i.test(all) ? "Male" : null;
  const sawIdNumber = /(?<!\d)\d{4}\s?\d{4}\s?\d{4}(?!\d)/.test(all);
  const dobLine = lines.findIndex((l) => /DOB|Date of Birth|जन्म/i.test(l));
  const candidates = (dobLine > 0 ? lines.slice(Math.max(0, dobLine - 3), dobLine).reverse() : [])
    .filter((l) => /^[A-Za-z][A-Za-z .']{2,40}$/.test(l) && !SKIP.test(l) && l.split(" ").length >= 2 && l.split(" ").length <= 4);
  const name = candidates[0]?.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\B\w+/g, (w) => w.toLowerCase()) ?? null;
  return { name, dob, age: dob ? ageOn(dob, now) : null, gender, sawIdNumber };
}
