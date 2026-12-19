// Reads total, date and supplier from receipt text (Basic Scan, ARCHITECTURE §7.1).

export interface ScanResult {
  supplier: string;
  date: string; // YYYY-MM-DD or ""
  totalSen: number;
  taxSen: number;
  uin: string;
  confident: { supplier: boolean; date: boolean; total: boolean };
  method: "basic" | "smart";
}

const TOTAL_WORDS = /(grand\s*total|total\s*amount|amount\s*due|net\s*total|total\s*\(rm\)|jumlah\s*besar|jumlah\s*bersih|jumlah|total|合计|总计|總計|应付|實付|实付)/i;
const SKIP_TOTAL = /(sub\s*-?\s*total|subtotal|total\s*qty|total\s*item|jumlah\s*kecil|小计|小計|change|baki|tunai|cash\s*tendered|rounding|pembundaran)/i;
const TAX_WORDS = /(sst|service\s*tax|cukai|gst|税)/i;
const MONEY = /(?:RM\s*)?(\d{1,3}(?:[,\s]\d{3})*(?:[.,]\d{2})|\d+[.,]\d{2})(?!\d)/gi;
const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, mac: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, ogo: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dis: 12,
};

function moneyValues(line: string): number[] {
  const out: number[] = [];
  for (const m of line.matchAll(MONEY)) {
    let s = m[1].replace(/\s/g, "");
    // 1,234.56 or 1.234,56 or 12,50
    if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
    const v = Math.round(Number(s) * 100);
    if (Number.isFinite(v) && v > 0 && v < 100_000_000) out.push(v);
  }
  return out;
}

function validDate(y: number, m: number, d: number): string {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return "";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function findDate(text: string): string {
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) return validDate(+m[3], +m[2], +m[1]); // Malaysia: day first
  m = text.match(/\b(\d{1,2})[\s-]*(jan|feb|mar|mac|apr|may|mei|jun|jul|aug|ogo|sep|oct|okt|nov|dec|dis)[a-z]*[\s-,]*(\d{2,4})\b/i);
  if (m) return validDate(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  m = text.match(/(20\d{2})年(\d{1,2})月(\d{1,2})日/);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  return "";
}

export function parseReceipt(text: string): ScanResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Total: the last "total" line that isn't a subtotal; else the largest amount.
  let totalSen = 0;
  let totalConfident = false;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (!TOTAL_WORDS.test(l) || SKIP_TOTAL.test(l) || TAX_WORDS.test(l)) continue;
    let vals = moneyValues(l);
    if (!vals.length && lines[i + 1]) vals = moneyValues(lines[i + 1]);
    if (vals.length) {
      totalSen = vals[vals.length - 1];
      totalConfident = true;
      break;
    }
  }
  if (!totalSen) {
    const all = lines.flatMap(moneyValues);
    if (all.length) totalSen = Math.max(...all);
  }

  let taxSen = 0;
  for (const l of lines) {
    if (TAX_WORDS.test(l) && !/no\.?|reg|id/i.test(l)) {
      const v = moneyValues(l);
      if (v.length) taxSen = v[v.length - 1];
    }
  }
  if (taxSen >= totalSen) taxSen = 0;

  // Supplier: first line with letters that isn't an address / phone / registration line.
  let supplier = "";
  for (const l of lines.slice(0, 6)) {
    if (!/\p{L}{3,}/u.test(l)) continue;
    if (/(tel|phone|fax|no\.|reg|gst|sst|jalan|lot|taman|www|http|@|receipt|resit|invoice|invois|tax|cashier)/i.test(l)) continue;
    supplier = l.replace(/[^\p{L}\p{N}&().,' -]/gu, "").replace(/\s+/g, " ").trim();
    if (supplier.length >= 3) break;
  }

  const uin = (text.match(/\b(?:UIN|UUID|e-?invoice\s*(?:no|id)?)[:\s]*([A-Z0-9-]{10,})/i) || [])[1] || "";
  const date = findDate(text);
  return {
    supplier: supplier.slice(0, 60),
    date,
    totalSen,
    taxSen,
    uin,
    confident: { supplier: false, date: Boolean(date), total: totalConfident },
    method: "basic",
  };
}
