// UI helpers over the books.
import type { Account, Books, Document, EntryType, Journal, JournalLine, Lang } from "../domain/types";
import { profitEffect, voidedIds } from "../domain/journal";
import { allocatedByDoc } from "../domain/reports";
import { isMoneyCode } from "../domain/coa";
import type { T } from "../lib/i18n";
import type { Key } from "../locales/en";

export function accName(a: Account | undefined, lang: Lang): string {
  if (!a) return "";
  return (lang === "ms" ? a.name_ms : lang === "zh" ? a.name_zh : a.name_en) || a.name_en;
}

export function accLabel(books: Books, code: string, lang: Lang): string {
  return accName(books.accounts.find((a) => a.code === code), lang) || code;
}

export function moneyAccounts(books: Books): Account[] {
  return books.accounts.filter((a) => a.is_money && !a.hidden).sort((a, b) => a.code.localeCompare(b.code));
}

export function accountsFor(books: Books, kind: "sales" | "cost" | "expense" | "costexp" | "asset" | "income" | "all"): Account[] {
  const ok = (a: Account) => {
    if (a.hidden) return false;
    const c = a.code[0];
    switch (kind) {
      case "sales":
        return c === "4" && !["4800", "4900", "4950"].includes(a.code);
      case "income":
        return c === "4" && !["4800", "4950"].includes(a.code);
      case "cost":
        return c === "5" && a.code !== "5900";
      case "expense":
        return c === "6" && !["6800"].includes(a.code);
      case "costexp":
        return (c === "5" && a.code !== "5900") || (c === "6" && a.code !== "6800");
      case "asset":
        return a.code >= "1500" && a.code < "1590";
      default:
        return true;
    }
  };
  return books.accounts.filter(ok).sort((a, b) => a.code.localeCompare(b.code));
}

export function contactName(books: Books, id: string, t: T): string {
  if (!id) return t("walkIn");
  return books.contacts.find((c) => c.contact_id === id)?.name || "—";
}

export function userName(books: Books, id: string): string {
  return books.users.find((u) => u.user_id === id)?.name || "";
}

export function entryLabel(type: EntryType, t: T, sdn: boolean): string {
  if (sdn && (type === "E10" || type === "E11" || type === "E12")) return t(`director${type}` as Key);
  return t(type as Key);
}

export function badgeFor(type: EntryType, t: T): { cls: string; text: string } {
  const e = profitEffect(type);
  if (e === "income") return { cls: "b-income", text: t("badgeIncome") };
  if (e === "cost") return { cls: "b-cost", text: t("badgeCost") };
  if (e === "depends") return { cls: "b-none", text: t("badgeDepends") };
  return { cls: "b-none", text: t("badgeNone") };
}

/** Lines grouped by journal. */
export function linesByJournal(books: Books): Map<string, JournalLine[]> {
  const m = new Map<string, JournalLine[]>();
  for (const l of books.lines) {
    const a = m.get(l.journal_id);
    if (a) a.push(l);
    else m.set(l.journal_id, [l]);
  }
  return m;
}

/** Signed money movement of a journal (+ in, − out), or the journal size if no money moved. */
export function journalAmount(lines: JournalLine[]): { sen: number; money: boolean } {
  let m = 0;
  let any = false;
  for (const l of lines) {
    if (isMoneyCode(l.account_code)) {
      m += l.debit_sen - l.credit_sen;
      any = true;
    }
  }
  if (any && m !== 0) return { sen: m, money: true };
  return { sen: lines.reduce((a, l) => a + l.debit_sen, 0), money: false };
}

/** The main category of an entry (first non-money, non-system line). */
export function journalCategory(lines: JournalLine[]): string {
  const pick = lines.find((l) => !isMoneyCode(l.account_code) && !["1100", "2000", "2100", "6200", "4800", "4950"].includes(l.account_code));
  return pick?.account_code || lines.find((l) => !isMoneyCode(l.account_code))?.account_code || "";
}

export interface DocStatus {
  key: "paid" | "part" | "unpaid" | "overdue" | "void" | "delivered" | "invoiced" | "none";
  cls: string;
  text: string;
  outstanding: number;
}

export function docStatus(books: Books, d: Document, t: T, today: string): DocStatus {
  const voided = voidedIds(books.journals);
  if (d.journal_id && voided.has(d.journal_id)) return { key: "void", cls: "b-danger", text: t("statusVoid"), outstanding: 0 };
  if (books.log.some((l) => l.action === "void_document" && l.entity_id === d.document_id)) return { key: "void", cls: "b-danger", text: t("statusVoid"), outstanding: 0 };
  if (d.doc_type === "DO" || d.doc_type === "QT") {
    const inv = books.documents.find((x) => x.converted_from_id === d.document_id);
    return inv ? { key: "invoiced", cls: "b-income", text: t("statusInvoiced"), outstanding: 0 } : { key: "delivered", cls: "b-none", text: d.doc_type === "DO" ? t("statusDelivered") : t("docQT"), outstanding: 0 };
  }
  if (d.doc_type === "INV" || d.doc_type === "BILL") {
    const paid = allocatedByDoc(books.allocations, books.journals).get(d.document_id) || 0;
    const out = d.total_sen - paid;
    if (out <= 0) return { key: "paid", cls: "b-income", text: t("statusPaid"), outstanding: 0 };
    if (d.due_date && d.due_date < today) return { key: "overdue", cls: "b-danger", text: t("statusOverdue"), outstanding: out };
    if (paid > 0) return { key: "part", cls: "b-cost", text: t("statusPartPaid"), outstanding: out };
    return { key: "unpaid", cls: "b-none", text: t("statusUnpaid"), outstanding: out };
  }
  return { key: "paid", cls: "b-income", text: t("statusPaid"), outstanding: 0 };
}

export function isPending(j: Journal): boolean {
  return Boolean(j.source && j.source.startsWith("inbox:") && !j.locked_at && j.status !== "locked");
}

export function docTypeLabel(type: string, t: T): string {
  return t(`doc${type}` as Key);
}

export function companyAddress(books: Books): string {
  const c = books.company;
  return [c.address_1, c.address_2, c.address_3, [c.postcode, c.city].filter(Boolean).join(" "), c.state].filter(Boolean).join(", ");
}
