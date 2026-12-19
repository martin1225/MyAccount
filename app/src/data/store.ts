// Repository interface (ARCHITECTURE §2). The UI talks only to this.
import type { Batch, Books, Company, Role, Settings } from "../domain/types";

export interface PrivateSettings {
  schema_version: number;
  smart_scan: {
    provider: "gemini";
    api_key: string;
    model: string;
    enabled: boolean;
    free_tier_notice_accepted_at: string;
  };
}

export const defaultPrivate = (): PrivateSettings => ({
  schema_version: 1,
  smart_scan: { provider: "gemini", api_key: "", model: "gemini-flash-latest", enabled: false, free_tier_notice_accepted_at: "" },
});

export type ListField = "accounts" | "contacts" | "products" | "supplierMemory" | "users";

export interface RefreshResult {
  books: Books;
  changed: boolean;
  locked?: number;
  rejected?: number;
  needsPick?: string[];
}

export interface Store {
  readonly mode: "demo" | "google";
  readonly role: Role;
  readonly userId: string;
  readonly slot: number;
  /** Staff write to their own Inbox: entries start as pending. */
  readonly inbox: boolean;
  load(): Promise<Books | null>;
  refresh(force?: boolean): Promise<RefreshResult>;
  append(batch: Batch): Promise<void>;
  upsert(field: ListField, row: object): Promise<void>;
  saveCompany(c: Company): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  upload(blob: Blob, name: string): Promise<string>;
  attachmentUrl(id: string): Promise<string | null>;
  getPrivate(): Promise<PrivateSettings>;
  setPrivate(p: PrivateSettings): Promise<void>;
  sheetUrl(): string | null;
  /** Inbox corrections and lock status (staff own pending rows; owner locks). */
  updateInboxStatus?(userId: string, updates: { journalIds: string[]; documentIds: string[]; status: "locked" | "rejected"; reason?: string }): Promise<void>;
}

export function mergeBatch(books: Books, batch: Batch): Books {
  const add = <T extends object>(arr: T[], rows: T[], key: keyof T) => {
    const seen = new Set(arr.map((r) => r[key]));
    return [...arr, ...rows.filter((r) => !seen.has(r[key]))];
  };
  return {
    ...books,
    journals: add(books.journals, batch.journals, "journal_id"),
    lines: add(books.lines, batch.lines, "line_id"),
    documents: add(books.documents, batch.documents, "document_id"),
    docLines: add(books.docLines, batch.docLines, "line_id"),
    allocations: add(books.allocations, batch.allocations, "allocation_id"),
    log: add(books.log, batch.log, "log_id"),
  };
}

const KEYS: Record<ListField, string> = {
  accounts: "code",
  contacts: "contact_id",
  products: "product_id",
  supplierMemory: "supplier_key",
  users: "user_id",
};

export function listKey(field: ListField): string {
  return KEYS[field];
}

export function upsertInBooks(books: Books, field: ListField, row: object): Books {
  const key = KEYS[field] as string;
  const arr = books[field] as unknown as Record<string, unknown>[];
  const r = row as Record<string, unknown>;
  const i = arr.findIndex((x) => x[key] === r[key]);
  const next = i >= 0 ? arr.map((x, j) => (j === i ? { ...x, ...r } : x)) : [...arr, r];
  return { ...books, [field]: next } as Books;
}
