// Entry types → double entry (ACCOUNTING_DESIGN §4).
import type { Batch, EntryType, Journal, JournalLine, Structure } from "./types";
import { isMoneyCode } from "./coa";
import { nowISO, ulid } from "../lib/util";

export interface Leg {
  code: string;
  dr: number;
  cr: number;
  contact?: string;
  memo?: string;
}

export interface EntryInput {
  type: EntryType;
  date: string;
  description: string;
  contactId?: string;
  /** Main amount. E01/E02: sales value before discount and tax. Otherwise the amount paid / received. */
  amountSen: number;
  moneyCode?: string;
  /** Sales / cost / expense / asset / income account. */
  accountCode?: string;
  /** E05, E09: not paid yet (Cr 2000). */
  payLater?: boolean;
  /** E01: fees deducted by platform / bank. */
  feesSen?: number;
  taxSen?: number;
  discountSen?: number;
  /** Positive = total rounded up (Cr 4950); negative = rounded down (Dr 4950). */
  roundingSen?: number;
  /** E01: money split across accounts. Sum must equal the amount received. */
  splits?: { code: string; sen: number }[];
  /** E01/E02 from documents: sales split by account. Sum must equal amountSen. */
  salesLines?: { code: string; sen: number }[];
  interestSen?: number;
  toMoneyCode?: string;
  manual?: Leg[];
}

export interface EntryMeta {
  userId: string;
  source: string;
  documentId?: string;
  attachmentIds?: string[];
  scanMethod?: Journal["scan_method"];
  einvoiceUin?: string;
  inbox?: boolean;
}

/** Profit effect badge (UX U5). */
export function profitEffect(type: EntryType): "income" | "cost" | "none" | "depends" {
  switch (type) {
    case "E01":
    case "E02":
    case "E04":
      return "income";
    case "E05":
    case "E06":
    case "E07":
    case "E11":
      return "cost";
    case "E14":
      return "depends";
    case "E16":
      return "depends";
    default:
      return "none";
  }
}

export function ownerEquityCode(structure: Structure): string {
  return structure === "sdn" ? "2200" : "3000";
}

export function legsFor(input: EntryInput, structure: Structure): Leg[] {
  const a = input.amountSen;
  const m = input.moneyCode || "1000";
  const acc = input.accountCode || "";
  const c = input.contactId || "";
  const L: Leg[] = [];
  const dr = (code: string, sen: number, contact = "") => sen && L.push({ code, dr: sen, cr: 0, contact });
  const cr = (code: string, sen: number, contact = "") => sen && L.push({ code, dr: 0, cr: sen, contact });

  switch (input.type) {
    case "E01":
    case "E02": {
      const disc = input.discountSen || 0;
      const tax = input.taxSen || 0;
      const rnd = input.roundingSen || 0;
      const total = a - disc + tax + rnd;
      if (input.type === "E01") {
        const fees = input.feesSen || 0;
        const received = total - fees;
        if (input.splits && input.splits.length) {
          for (const s of input.splits) dr(s.code, s.sen);
        } else dr(m, received);
        dr("6200", fees);
      } else {
        dr("1100", total, c);
      }
      dr("4800", disc);
      const sales = input.salesLines && input.salesLines.length ? input.salesLines : [{ code: acc || "4000", sen: a }];
      for (const s of sales) cr(s.code, s.sen);
      cr("2100", tax);
      if (rnd > 0) cr("4950", rnd);
      if (rnd < 0) dr("4950", -rnd);
      break;
    }
    case "E03":
      dr(m, a);
      cr("1100", a, c);
      break;
    case "E04":
      dr(m, a);
      cr(acc || "4900", a);
      break;
    case "E05":
    case "E09":
      dr(acc || (input.type === "E05" ? "5000" : "1500"), a);
      if (input.payLater) cr("2000", a, c);
      else cr(m, a);
      break;
    case "E06":
      dr(acc || "6999", a);
      cr(m, a);
      break;
    case "E07":
      dr(acc || "6999", a);
      cr("2000", a, c);
      break;
    case "E08":
      dr("2000", a, c);
      cr(m, a);
      break;
    case "E10":
      dr(m, a);
      cr(ownerEquityCode(structure), a);
      break;
    case "E11":
      dr(acc || "6999", a);
      cr(ownerEquityCode(structure), a);
      break;
    case "E12":
      dr(structure === "sdn" ? "2200" : "3100", a);
      cr(m, a);
      break;
    case "E13":
      dr(m, a);
      cr("2500", a);
      break;
    case "E14": {
      const interest = Math.min(input.interestSen || 0, a);
      dr("2500", a - interest);
      dr("6900", interest);
      cr(m, a);
      break;
    }
    case "E15":
      dr(input.toMoneyCode || "1010", a);
      cr(m, a);
      break;
    case "E17":
      dr("2100", a);
      cr(m, a);
      break;
    case "E00":
    case "E16":
      for (const l of input.manual || []) L.push({ ...l });
      break;
  }
  return L;
}

export function isBalanced(legs: { dr: number; cr: number }[]): boolean {
  let d = 0;
  let k = 0;
  for (const l of legs) {
    if (l.dr < 0 || l.cr < 0) return false;
    if (l.dr > 0 && l.cr > 0) return false;
    d += l.dr;
    k += l.cr;
  }
  return d === k && d > 0;
}

export class EntryError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

/** Build journal + lines. Throws EntryError if it does not balance. */
export function buildJournal(input: EntryInput, structure: Structure, meta: EntryMeta): Batch & { journal: Journal } {
  const legs = legsFor(input, structure).filter((l) => l.dr > 0 || l.cr > 0);
  if (!isBalanced(legs)) throw new EntryError("unbalanced");
  for (const l of legs) {
    if (!/^\d{4}$/.test(l.code)) throw new EntryError("bad_account");
    if ((l.code === "1100" || l.code === "2000") && !l.contact) throw new EntryError("contact_required");
  }
  const id = ulid();
  const at = nowISO();
  const journal: Journal = {
    journal_id: id,
    date: input.date,
    entry_type: input.type,
    description: input.description,
    contact_id: input.contactId || "",
    document_id: meta.documentId || "",
    reverses_journal_id: "",
    source: meta.source,
    created_by: meta.userId,
    created_at: at,
    locked_at: "",
    attachment_ids: (meta.attachmentIds || []).join(","),
    scan_method: meta.scanMethod || "none",
    einvoice_uin: meta.einvoiceUin || "",
    ...(meta.inbox ? { status: "pending" as const, updated_at: at, reject_reason: "" } : {}),
  };
  const lines: JournalLine[] = legs.map((l, i) => ({
    line_id: ulid(),
    journal_id: id,
    line_no: i + 1,
    account_code: l.code,
    debit_sen: l.dr,
    credit_sen: l.cr,
    contact_id: l.contact || "",
    memo: l.memo || "",
  }));
  return { journal, journals: [journal], lines, documents: [], docLines: [], allocations: [], log: [] };
}

/** A void is a new journal with every line flipped (ACCOUNTING_DESIGN P3). */
export function buildReversal(
  original: Journal,
  lines: JournalLine[],
  date: string,
  reason: string,
  meta: EntryMeta,
): Batch {
  const id = ulid();
  const at = nowISO();
  const journal: Journal = {
    ...original,
    journal_id: id,
    date,
    description: `Void: ${original.description}${reason ? " — " + reason : ""}`,
    reverses_journal_id: original.journal_id,
    source: meta.source,
    created_by: meta.userId,
    created_at: at,
    locked_at: "",
    attachment_ids: "",
    ...(meta.inbox ? { status: "pending" as const, updated_at: at, reject_reason: "" } : {}),
  };
  const out: JournalLine[] = lines
    .filter((l) => l.journal_id === original.journal_id)
    .map((l, i) => ({
      line_id: ulid(),
      journal_id: id,
      line_no: i + 1,
      account_code: l.account_code,
      debit_sen: l.credit_sen,
      credit_sen: l.debit_sen,
      contact_id: l.contact_id,
      memo: l.memo,
    }));
  return { journals: [journal], lines: out, documents: [], docLines: [], allocations: [], log: [] };
}

export function voidedIds(journals: Journal[]): Set<string> {
  const s = new Set<string>();
  for (const j of journals) if (j.reverses_journal_id) s.add(j.reverses_journal_id);
  return s;
}

/** Journals whose every line is a money account = transfers (excluded from cash flow). */
export function isTransfer(lines: JournalLine[]): boolean {
  return lines.length > 0 && lines.every((l) => isMoneyCode(l.account_code));
}
