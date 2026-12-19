// Tab definitions (DATA_DESIGN §3–§5). Columns are found by header name (D4).
import type { Books } from "../domain/types";

export type ColType = "s" | "n" | "b";
export interface TabDef {
  name: string;
  cols: [string, ColType][];
  key?: string;
}

const s = (n: string): [string, ColType] => [n, "s"];
const n = (x: string): [string, ColType] => [x, "n"];
const b = (x: string): [string, ColType] => [x, "b"];

const INBOX_EXTRA = [s("status"), s("updated_at"), s("reject_reason")];

export const T = {
  Meta: { name: "Meta", cols: [s("key"), s("value")] },
  Users: {
    name: "Users",
    key: "user_id",
    cols: [s("user_id"), s("name"), s("email"), s("role"), n("series_slot"), s("inbox_file_id"), s("attachments_folder_id"), s("status"), s("invited_at"), s("removed_at")],
  },
  Journals: {
    name: "Journals",
    key: "journal_id",
    cols: [
      s("journal_id"), s("date"), s("entry_type"), s("description"), s("contact_id"), s("document_id"), s("reverses_journal_id"),
      s("source"), s("created_by"), s("created_at"), s("locked_at"), s("attachment_ids"), s("scan_method"), s("einvoice_uin"),
    ],
  },
  JournalLines: {
    name: "JournalLines",
    key: "line_id",
    cols: [s("line_id"), s("journal_id"), n("line_no"), s("account_code"), n("debit_sen"), n("credit_sen"), s("contact_id"), s("memo")],
  },
  Documents: {
    name: "Documents",
    key: "document_id",
    cols: [
      s("document_id"), s("doc_type"), s("doc_number"), s("supplier_ref"), s("doc_date"), s("due_date"), s("contact_id"),
      n("subtotal_sen"), n("discount_sen"), n("tax_sen"), n("rounding_sen"), n("total_sen"), s("journal_id"), s("converted_from_id"),
      s("language"), s("pdf_file_id"), s("notes"), s("created_by"), s("created_at"), s("locked_at"), s("source"),
    ],
  },
  DocumentLines: {
    name: "DocumentLines",
    key: "line_id",
    cols: [
      s("line_id"), s("document_id"), n("line_no"), s("product_id"), s("description"), n("qty"), n("unit_price_sen"), n("discount_sen"),
      b("taxable"), n("tax_rate_bp"), n("tax_sen"), n("amount_sen"), s("account_code"),
    ],
  },
  Allocations: {
    name: "Allocations",
    key: "allocation_id",
    cols: [s("allocation_id"), s("payment_journal_id"), s("document_id"), n("amount_sen"), s("created_at"), s("created_by")],
  },
  MonthLocks: { name: "MonthLocks", cols: [s("month"), s("locked_at"), s("locked_by")] },
  Log: { name: "Log", key: "log_id", cols: [s("log_id"), s("at"), s("user_id"), s("action"), s("entity"), s("entity_id"), s("details")] },
  Company: { name: "Company", cols: [s("key"), s("value")] },
  Settings: { name: "Settings", cols: [s("key"), s("value")] },
  Accounts: {
    name: "Accounts",
    key: "code",
    cols: [s("code"), s("name_en"), s("name_ms"), s("name_zh"), s("class"), s("cf_group"), b("is_money"), b("is_system"), b("hidden"), n("sort")],
  },
  Contacts: {
    name: "Contacts",
    key: "contact_id",
    cols: [
      s("contact_id"), s("kind"), s("name"), s("phone"), s("email"), s("address"), s("tin"), s("id_or_brn"), s("sst_no"),
      n("payment_terms_days"), s("default_account_code"), b("hidden"), s("created_by"), s("created_at"), s("updated_by"), s("updated_at"),
    ],
  },
  Products: {
    name: "Products",
    key: "product_id",
    cols: [s("product_id"), s("name"), s("unit"), n("price_sen"), b("taxable"), s("sales_account_code"), b("hidden"), s("created_by"), s("created_at"), s("updated_by"), s("updated_at")],
  },
  SupplierMemory: {
    name: "SupplierMemory",
    key: "supplier_key",
    cols: [s("supplier_key"), s("contact_id"), s("entry_type"), s("account_code"), s("updated_at"), s("updated_by")],
  },
} satisfies Record<string, TabDef>;

export type TabName = keyof typeof T;

export function inboxDef(def: TabDef): TabDef {
  if (def.name === "Journals" || def.name === "Documents") return { ...def, cols: [...def.cols, ...INBOX_EXTRA] };
  if (def.name === "Allocations") return { ...def, cols: [...def.cols, s("status")] };
  return def;
}

export const MAIN_TABS: TabName[] = ["Meta", "Users", "Journals", "JournalLines", "Documents", "DocumentLines", "Allocations", "MonthLocks", "Log"];
export const LISTS_TABS: TabName[] = ["Meta", "Company", "Settings", "Accounts", "Contacts", "Products", "SupplierMemory", "Log"];
export const INBOX_TABS: TabName[] = ["Meta", "Journals", "JournalLines", "Documents", "DocumentLines", "Allocations", "Log"];
export const TXN_TABS = ["Journals", "JournalLines", "Documents", "DocumentLines", "Allocations"] as const;

/** Map a Batch / Books field to its tab. */
export const FIELD_TAB: Record<string, TabName> = {
  journals: "Journals",
  lines: "JournalLines",
  documents: "Documents",
  docLines: "DocumentLines",
  allocations: "Allocations",
  log: "Log",
  accounts: "Accounts",
  contacts: "Contacts",
  products: "Products",
  supplierMemory: "SupplierMemory",
  users: "Users",
};

export const SCHEMA_VERSION = 1;

export type Cell = string | number | boolean;

/** Convert a sheet row (by header) to an object, using the column types. */
export function rowToObject(headers: string[], row: Cell[], def: TabDef): Record<string, unknown> {
  const types = new Map(def.cols);
  const o: Record<string, unknown> = {};
  headers.forEach((h, i) => {
    if (!h) return;
    const v = row[i];
    const t = types.get(h) || "s";
    if (t === "n") {
      const x = typeof v === "number" ? v : Number(v);
      o[h] = v === "" || v === undefined || v === null || !Number.isFinite(x) ? (h === "series_slot" || h === "payment_terms_days" ? "" : 0) : x;
    } else if (t === "b") o[h] = v === true || v === "TRUE" || v === "true";
    else o[h] = v === undefined || v === null ? "" : String(v);
  });
  // Columns missing from an old file get defaults.
  for (const [c, t] of def.cols) if (!(c in o)) o[c] = t === "n" ? 0 : t === "b" ? false : "";
  return o;
}

export function objectToRow(headers: string[], o: Record<string, unknown>): Cell[] {
  return headers.map((h) => {
    const v = o[h];
    if (v === undefined || v === null) return "";
    if (typeof v === "boolean" || typeof v === "number") return v;
    return String(v);
  });
}

export function kvToObject<T>(rows: Cell[][], defaults: T): T {
  const o: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
  for (const r of rows) {
    const k = String(r[0] ?? "");
    if (!k || k === "key") continue;
    const d = o[k];
    const v = r[1];
    if (typeof d === "number") o[k] = Number(v) || 0;
    else if (typeof d === "boolean") o[k] = v === true || v === "TRUE" || v === "true";
    else o[k] = v === undefined ? "" : String(v);
  }
  return o as T;
}

export function objectToKv(o: object): Cell[][] {
  return [["key", "value"], ...Object.entries(o).map(([k, v]) => [k, typeof v === "boolean" ? v : typeof v === "number" ? v : String(v ?? "")] as Cell[])];
}

export type BooksField = keyof Books;
