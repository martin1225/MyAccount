// Small shared helpers: IDs, money, dates.

// ---------- ULID (time-sortable unique IDs, created on the phone) ----------
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
let lastTime = 0;
let lastRand: number[] = [];

export function ulid(now = Date.now()): string {
  let rand: number[];
  if (now === lastTime) {
    // Same millisecond: increment the random part so IDs stay sorted.
    rand = lastRand.slice();
    for (let i = rand.length - 1; i >= 0; i--) {
      if (rand[i] < 31) {
        rand[i]++;
        break;
      }
      rand[i] = 0;
    }
  } else {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b % 32);
  }
  lastTime = now;
  lastRand = rand;
  let t = now;
  let time = "";
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[t % 32] + time;
    t = Math.floor(t / 32);
  }
  return time + rand.map((n) => CROCKFORD[n]).join("");
}

// ---------- Money (integer sen) ----------
export function toSen(input: string | number): number {
  if (typeof input === "number") return Math.round(input * 100);
  const clean = input.replace(/[^0-9.\-]/g, "");
  if (!clean || clean === "." || clean === "-") return 0;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function fmtRM(sen: number, opts: { brackets?: boolean; plain?: boolean } = {}): string {
  const neg = sen < 0;
  const abs = Math.abs(sen);
  const s = (abs / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (opts.plain) return (neg ? "-" : "") + s;
  if (neg) return opts.brackets ? `(RM ${s})` : `-RM ${s}`;
  return `RM ${s}`;
}

export function fmtNum(sen: number): string {
  const abs = Math.abs(sen) / 100;
  const s = abs.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sen < 0 ? `(${s})` : s;
}

/** Round to the nearest 5 sen (Malaysian cash rounding). */
export function round5(sen: number): number {
  return Math.round(sen / 5) * 5;
}

// ---------- Dates (Malaysia time, YYYY-MM-DD) ----------
export function todayMY(): string {
  return dateMY(new Date());
}

export function dateMY(d: Date): string {
  const my = new Date(d.getTime() + 8 * 3600 * 1000);
  return my.toISOString().slice(0, 10);
}

export function nowISO(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_MS = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];

export function fmtDate(date: string, lang = "en"): string {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  if (lang === "zh") return `${y}年${m}月${d}日`;
  const names = lang === "ms" ? MONTHS_MS : MONTHS;
  return `${d} ${names[m - 1]} ${y}`;
}

export function fmtMonth(ym: string, lang = "en"): string {
  const [y, m] = ym.split("-").map(Number);
  if (lang === "zh") return `${y}年${m}月`;
  const names = lang === "ms" ? MONTHS_MS : MONTHS;
  return `${names[m - 1]} ${y}`;
}

export function monthStart(date: string): string {
  return date.slice(0, 7) + "-01";
}

export function monthEnd(date: string): string {
  const [y, m] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${date.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

export function shiftMonth(date: string, delta: number): string {
  const [y, m] = date.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 10);
}

export function normaliseKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cls(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
