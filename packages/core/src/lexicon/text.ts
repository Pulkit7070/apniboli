const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const TOKEN = /[\p{L}\p{M}\p{N}]+(?:\.\p{N}+)?/gu;

export function normalize(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/़/g, "")
    .replace(/ँ/g, "ं")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

export function skeleton(token: string): string {
  if (!/[a-z]/.test(token)) return token;
  return token
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/chch/g, "ch")
    .replace(/cch/g, "ch")
    .replace(/([a-z])\1+/g, "$1");
}

export interface Utterance {
  readonly raw: string;
  readonly norm: string;
  readonly display: readonly string[];
  readonly keys: readonly string[];
}

export function prepare(raw: string): Utterance {
  const norm = normalize(raw);
  const keys = (norm.match(TOKEN) ?? []).map(skeleton);
  const shown = raw.normalize("NFC").match(TOKEN) ?? [];
  const display = shown.length === keys.length ? shown : keys;
  return { raw, norm, display, keys };
}

export interface Match<T> {
  readonly tag: T;
  readonly start: number;
  readonly end: number;
}

export interface PhraseTable<T> {
  find(keys: readonly string[]): Match<T>[];
}

export function phraseTable<T>(entries: ReadonlyArray<readonly [T, readonly string[]]>): PhraseTable<T> {
  const compiled = entries
    .flatMap(([tag, phrases]) => phrases.map((p) => ({ tag, keys: (normalize(p).match(TOKEN) ?? []).map(skeleton) })))
    .filter((p) => p.keys.length > 0)
    .sort((a, b) => b.keys.length - a.keys.length);
  return {
    find(keys) {
      const out: Match<T>[] = [];
      let i = 0;
      while (i < keys.length) {
        const hit = compiled.find((p) => p.keys.every((k, j) => keys[i + j] === k));
        if (hit) {
          out.push({ tag: hit.tag, start: i, end: i + hit.keys.length });
          i += hit.keys.length;
        } else {
          i += 1;
        }
      }
      return out;
    },
  };
}
