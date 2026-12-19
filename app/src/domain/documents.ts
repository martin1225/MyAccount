// Documents: totals, SST, rounding, numbering, posting (ACCOUNTING_DESIGN §4.5, §5; DATA_DESIGN §7).
import type { Batch, Document, DocumentLine, DocType, Lang, Settings, Structure } from "./types";
import { buildJournal, type EntryMeta } from "./journal";
import { addDays, nowISO, round5, ulid } from "../lib/util";

export interface DraftLine {
  product_id?: string;
  description: string;
  qty: number;
  unit_price_sen: number;
  discount_sen?: number;
  taxable?: boolean;
  account_code: string;
}

export interface DraftDoc {
  doc_type: "CS" | "INV" | "DO" | "QT";
  doc_date: string;
  contact_id: string;
  lines: DraftLine[];
  discount_sen: number;
  notes: string;
  /** CS only: money account(s) the customer paid into. */
  moneyCode?: string;
  paidInCash?: boolean;
  due_days?: number;
  converted_from_id?: string;
  language: Lang;
}

export interface Totals {
  lines: { amount: number; tax: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  rounding: number;
  total: number;
}

export function computeTotals(d: Pick<DraftDoc, "lines" | "discount_sen" | "doc_type" | "paidInCash">, s: Settings, sstOn: boolean): Totals {
  const rate = sstOn ? s.sst_service_rate_bp : 0;
  const lines = d.lines.map((l) => {
    const gross = Math.round(l.qty * l.unit_price_sen) - (l.discount_sen || 0);
    if (!rate || l.taxable === false) return { amount: gross, tax: 0 };
    if (s.prices_include_sst) {
      const tax = Math.round((gross * rate) / (10000 + rate));
      return { amount: gross - tax, tax };
    }
    return { amount: gross, tax: Math.round((gross * rate) / 10000) };
  });
  const subtotal = lines.reduce((a, l) => a + l.amount, 0);
  const tax = lines.reduce((a, l) => a + l.tax, 0);
  const discount = Math.min(d.discount_sen || 0, subtotal);
  const before = subtotal - discount + tax;
  const rounding = d.doc_type === "CS" && d.paidInCash && s.cash_rounding ? round5(before) - before : 0;
  return { lines, subtotal, discount, tax, rounding, total: before + rounding };
}

/** Number series per person (DATA_DESIGN §7). Slot 0 → 0001–0999, slot n → n001–n999. */
export function nextDocNumber(prefix: string, date: string, slot: number, used: string[]): string | null {
  const yymm = date.slice(2, 4) + date.slice(5, 7);
  const head = `${prefix}-${yymm}-`;
  const base = slot * 1000;
  let max = base;
  for (const n of used) {
    if (!n.startsWith(head)) continue;
    const v = Number(n.slice(head.length));
    if (v > base && v < base + 1000 && v > max) max = v;
  }
  const next = max + 1;
  if (next >= base + 1000) return null;
  if (slot === 0 && next === 0) return null;
  return head + String(next).padStart(4, "0");
}

export function prefixFor(type: DocType, s: Settings): string {
  const k = `doc_prefix_${type}` as keyof Settings;
  return (s[k] as string) || type;
}

export interface IssueContext {
  settings: Settings;
  structure: Structure;
  sstOn: boolean;
  slot: number;
  usedNumbers: string[];
  meta: EntryMeta;
  defaultTerms: number;
}

/** Build the document rows and, for CS / INV, the journal (E01 / E02). */
export function issueDocument(d: DraftDoc, ctx: IssueContext): Batch & { document: Document } {
  const t = computeTotals(d, ctx.settings, ctx.sstOn);
  const number = nextDocNumber(prefixFor(d.doc_type, ctx.settings), d.doc_date, ctx.slot, ctx.usedNumbers);
  if (!number) throw new Error("series_full");
  const docId = ulid();
  const at = nowISO();
  const batch: Batch = { journals: [], lines: [], documents: [], docLines: [], allocations: [], log: [] };
  let journalId = "";
  if (d.doc_type === "CS" || d.doc_type === "INV") {
    const byAcc = new Map<string, number>();
    d.lines.forEach((l, i) => byAcc.set(l.account_code, (byAcc.get(l.account_code) || 0) + t.lines[i].amount));
    const j = buildJournal(
      {
        type: d.doc_type === "CS" ? "E01" : "E02",
        date: d.doc_date,
        description: `${number}`,
        contactId: d.contact_id,
        amountSen: t.subtotal,
        moneyCode: d.moneyCode,
        discountSen: t.discount,
        taxSen: t.tax,
        roundingSen: t.rounding,
        salesLines: [...byAcc].map(([code, sen]) => ({ code, sen })).filter((x) => x.sen !== 0),
      },
      ctx.structure,
      { ...ctx.meta, documentId: docId },
    );
    journalId = j.journal.journal_id;
    batch.journals.push(...j.journals);
    batch.lines.push(...j.lines);
  }
  const doc: Document = {
    document_id: docId,
    doc_type: d.doc_type,
    doc_number: number,
    supplier_ref: "",
    doc_date: d.doc_date,
    due_date: d.doc_type === "INV" ? addDays(d.doc_date, d.due_days ?? ctx.defaultTerms) : "",
    contact_id: d.contact_id,
    subtotal_sen: t.subtotal,
    discount_sen: t.discount,
    tax_sen: t.tax,
    rounding_sen: t.rounding,
    total_sen: t.total,
    journal_id: journalId,
    converted_from_id: d.converted_from_id || "",
    language: d.language,
    pdf_file_id: "",
    notes: d.notes,
    created_by: ctx.meta.userId,
    created_at: at,
    locked_at: "",
    source: ctx.meta.source,
    ...(ctx.meta.inbox ? { status: "pending" as const, updated_at: at, reject_reason: "" } : {}),
  };
  batch.documents.push(doc);
  d.lines.forEach((l, i) => {
    const line: DocumentLine = {
      line_id: ulid(),
      document_id: docId,
      line_no: i + 1,
      product_id: l.product_id || "",
      description: l.description,
      qty: l.qty,
      unit_price_sen: l.unit_price_sen,
      discount_sen: l.discount_sen || 0,
      taxable: l.taxable !== false && ctx.sstOn,
      tax_rate_bp: l.taxable !== false && ctx.sstOn ? ctx.settings.sst_service_rate_bp : 0,
      tax_sen: t.lines[i].tax,
      amount_sen: t.lines[i].amount,
      account_code: l.account_code,
    };
    batch.docLines.push(line);
  });
  return { ...batch, document: doc };
}

/** A receipt document (OR) for a customer payment, linked to its E03 journal. */
export function receiptDocument(
  journalId: string,
  date: string,
  contactId: string,
  amount: number,
  ctx: Pick<IssueContext, "settings" | "slot" | "usedNumbers" | "meta">,
  language: Lang,
): Document {
  const number = nextDocNumber(prefixFor("OR", ctx.settings), date, ctx.slot, ctx.usedNumbers);
  if (!number) throw new Error("series_full");
  const at = nowISO();
  return {
    document_id: ulid(),
    doc_type: "OR",
    doc_number: number,
    supplier_ref: "",
    doc_date: date,
    due_date: "",
    contact_id: contactId,
    subtotal_sen: amount,
    discount_sen: 0,
    tax_sen: 0,
    rounding_sen: 0,
    total_sen: amount,
    journal_id: journalId,
    converted_from_id: "",
    language,
    pdf_file_id: "",
    notes: "",
    created_by: ctx.meta.userId,
    created_at: at,
    locked_at: "",
    source: ctx.meta.source,
    ...(ctx.meta.inbox ? { status: "pending" as const, updated_at: at, reject_reason: "" } : {}),
  };
}

/** A supplier bill (BILL) recorded with E07 (DQ2). */
export function billDocument(journalId: string, date: string, dueDate: string, contactId: string, amount: number, supplierRef: string, meta: EntryMeta): Document {
  const at = nowISO();
  return {
    document_id: ulid(),
    doc_type: "BILL",
    doc_number: "",
    supplier_ref: supplierRef,
    doc_date: date,
    due_date: dueDate,
    contact_id: contactId,
    subtotal_sen: amount,
    discount_sen: 0,
    tax_sen: 0,
    rounding_sen: 0,
    total_sen: amount,
    journal_id: journalId,
    converted_from_id: "",
    language: "en",
    pdf_file_id: "",
    notes: "",
    created_by: meta.userId,
    created_at: at,
    locked_at: "",
    source: meta.source,
    ...(meta.inbox ? { status: "pending" as const, updated_at: at, reject_reason: "" } : {}),
  };
}
