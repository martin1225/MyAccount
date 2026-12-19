// Basic Scan (on the phone, Tesseract.js) and Smart Scan (Owner's own Gemini key).
import { parseReceipt, type ScanResult } from "./receiptParser";
import type { Lang } from "../domain/types";

/** Shrink and clean up a photo before reading or uploading it. */
export async function prepareImage(file: Blob, maxSide = 1600, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  return new Promise((r) => c.toBlob((b) => r(b || file), "image/jpeg", quality));
}

async function greyscale(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext("2d")!;
  ctx.filter = "grayscale(1) contrast(1.4)";
  ctx.drawImage(bmp, 0, 0);
  return new Promise((r) => c.toBlob((b) => r(b || file), "image/png"));
}

export async function basicScan(file: Blob, lang: Lang, onProgress?: (p: number) => void): Promise<ScanResult> {
  const { createWorker } = await import("tesseract.js");
  const langs = lang === "zh" ? ["eng", "msa", "chi_sim"] : ["eng", "msa"];
  const worker = await createWorker(langs, 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.(m.progress);
    },
  });
  try {
    const img = await greyscale(await prepareImage(file, 1600, 0.9));
    const { data } = await worker.recognize(img);
    return parseReceipt(data.text);
  } finally {
    await worker.terminate();
  }
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

const PROMPT = `You read Malaysian receipts, bills and invoices. Return JSON only:
{"supplier": string, "date": "YYYY-MM-DD" or "", "total": number (RM, the final amount paid), "tax": number (SST in RM, 0 if none),
 "einvoice_uin": string or "", "category_hint": one of "ingredients","goods_for_resale","packaging","rent","utilities","gas","internet_phone",
 "salaries","platform_fees","bank_charges","advertising","delivery","transport","repairs","cleaning","kitchen_supplies","small_tools",
 "licences","professional_fees","insurance","software","office_supplies","equipment","other"}.
Dates on Malaysian receipts are day first.`;

export const CATEGORY_HINT_ACCOUNT: Record<string, string> = {
  ingredients: "5000", goods_for_resale: "5010", packaging: "5020", rent: "6000", utilities: "6010", gas: "6020",
  internet_phone: "6030", salaries: "6100", platform_fees: "6200", bank_charges: "6210", advertising: "6300",
  delivery: "6400", transport: "6410", repairs: "6500", cleaning: "6510", kitchen_supplies: "6520", small_tools: "6530",
  licences: "6600", professional_fees: "6610", insurance: "6620", software: "6700", office_supplies: "6710",
  equipment: "1511", other: "6990",
};

export async function smartScan(file: Blob, apiKey: string, model: string): Promise<ScanResult & { categoryHint?: string }> {
  const img = await prepareImage(file, 1600, 0.85);
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || "gemini-flash-latest")}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: img.type || "image/jpeg", data: await toBase64(img) } }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 },
    }),
  });
  if (!res.ok) throw new Error(`gemini_${res.status}`);
  const data = await res.json();
  const text: string = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "{}";
  const j = JSON.parse(text.replace(/^```json|```$/g, ""));
  const sen = (v: unknown) => Math.round((Number(v) || 0) * 100);
  return {
    supplier: String(j.supplier || "").slice(0, 60),
    date: /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? j.date : "",
    totalSen: sen(j.total),
    taxSen: sen(j.tax),
    uin: String(j.einvoice_uin || ""),
    confident: { supplier: Boolean(j.supplier), date: Boolean(j.date), total: sen(j.total) > 0 },
    method: "smart",
    categoryHint: j.category_hint,
  };
}
