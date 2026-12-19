import { en, type Key } from "../locales/en";
import { ms } from "../locales/ms";
import { zh } from "../locales/zh";
import type { Lang } from "../domain/types";

const dicts: Record<Lang, Partial<Record<Key, string>>> = { en, ms, zh };

export type T = (key: Key, vars?: Record<string, string | number>) => string;

export function makeT(lang: Lang): T {
  const d = dicts[lang] || en;
  return (key, vars) => {
    let s = d[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

export type { Key };
