// Google Sheets repository (ARCHITECTURE §4–§5, DATA_DESIGN §6).
import { get, set } from "idb-keyval";
import type { Allocation, Batch, Books, Company, Document, DocumentLine, Journal, JournalLine, Role, Settings, User } from "../domain/types";
import { defaultCompany, defaultSettings } from "./defaults";
import { defaultPrivate, type ListField, type PrivateSettings, type RefreshResult, type Store, listKey } from "./store";
import {
  FIELD_TAB, INBOX_TABS, LISTS_TABS, MAIN_TABS, T, inboxDef, kvToObject, objectToKv, objectToRow, rowToObject,
  type Cell, type TabDef, type TabName,
} from "./schema";
import { appendRows, clearRange, colLetter, downloadFile, findFiles, getSheetMeta, modifiedTimes, readTabs, share, updateFileContent, uploadFile, writeRanges } from "../platform/gapi";
import { nowISO, ulid } from "../lib/util";
import { isBalanced } from "../domain/journal";
import { allocateOldestFirst, openItems } from "../domain/reports";

export interface GoogleSession {
  mode: "google";
  role: Role;
  userId: string;
  email: string;
  name: string;
  slot: number;
  companyId: string;
  companyName: string;
  ownerEmail: string;
  folderId: string;
  mainId: string;
  listsId: string;
  inboxId: string;
  attachmentsFolderId: string;
  privateFileId: string;
}

type FileKind = "main" | "lists" | "inbox";
interface FileRef {
  id: string;
  kind: FileKind;
  userId?: string;
}
interface FileCache {
  modifiedTime: string;
  tabs: Record<string, Cell[][]>;
  sheetIds?: Record<string, number>;
}

const fileKey = (id: string) => "g:file:" + id;

function tabsFor(kind: FileKind): TabName[] {
  return kind === "main" ? MAIN_TABS : kind === "lists" ? LISTS_TABS : INBOX_TABS;
}

function defFor(kind: FileKind, tab: TabName): TabDef {
  const d = T[tab] as TabDef;
  return kind === "inbox" ? inboxDef(d) : d;
}

function parseTab<R>(kind: FileKind, tab: TabName, rows: Cell[][] | undefined): R[] {
  if (!rows || rows.length < 2) return [];
  const headers = rows[0].map(String);
  const def = defFor(kind, tab);
  const out: R[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((c) => c === "" || c === undefined)) continue;
    const o = rowToObject(headers, r, def);
    if (def.key && !o[def.key]) continue; // damaged row
    out.push(o as R);
  }
  return out;
}

export class GoogleStore implements Store {
  readonly mode = "google" as const;
  private cache = new Map<string, FileCache>();
  private books: Books | null = null;

  constructor(public session: GoogleSession) {}

  get role() {
    return this.session.role;
  }
  get userId() {
    return this.session.userId;
  }
  get slot() {
    return this.session.slot;
  }
  get inbox() {
    return this.session.role === "staff";
  }

  private files(): FileRef[] {
    const s = this.session;
    const out: FileRef[] = [{ id: s.listsId, kind: "lists" }];
    if (s.role === "staff") {
      out.push({ id: s.inboxId, kind: "inbox", userId: s.userId });
      return out;
    }
    out.push({ id: s.mainId, kind: "main" });
    const main = this.cache.get(s.mainId);
    for (const u of parseTab<User>("main", "Users", main?.tabs.Users)) {
      if (u.role === "staff" && u.inbox_file_id) out.push({ id: u.inbox_file_id, kind: "inbox", userId: u.user_id });
    }
    return out;
  }

  /** Instant start from the phone's copy. */
  async load(): Promise<Books | null> {
    const ids = [this.session.listsId, this.session.mainId, this.session.inboxId].filter(Boolean);
    for (const id of ids) {
      const c = (await get(fileKey(id))) as FileCache | undefined;
      if (c) this.cache.set(id, c);
    }
    for (const f of this.files()) {
      if (!this.cache.has(f.id)) {
        const c = (await get(fileKey(f.id))) as FileCache | undefined;
        if (c) this.cache.set(f.id, c);
      }
    }
    if (!this.cache.get(this.session.listsId)) return null;
    this.books = this.assemble();
    return this.books;
  }

  private async readFile(f: FileRef, modifiedTime: string) {
    const prev = this.cache.get(f.id);
    const tabs = await readTabs(f.id, tabsFor(f.kind));
    const sheetIds = prev?.sheetIds || (await getSheetMeta(f.id)).sheetIds;
    const c: FileCache = { modifiedTime, tabs, sheetIds };
    this.cache.set(f.id, c);
    await set(fileKey(f.id), c);
  }

  async refresh(force = false): Promise<RefreshResult> {
    let changed = false;
    const needsPick: string[] = [];
    // Main/lists first (Users tells us which Inboxes exist), then Inboxes.
    for (let pass = 0; pass < 2; pass++) {
      const files = this.files().filter((f) => (pass === 0 ? f.kind !== "inbox" : f.kind === "inbox"));
      const times = await modifiedTimes(files.map((f) => f.id));
      await Promise.all(
        files.map(async (f) => {
          const t = times[f.id];
          if (!t) {
            if (this.session.role === "accountant" && f.kind === "inbox") needsPick.push(f.id);
            else if (!this.cache.has(f.id)) throw new Error("file_unavailable");
            return;
          }
          if (!force && this.cache.get(f.id)?.modifiedTime === t) return;
          await this.readFile(f, t);
          changed = true;
        }),
      );
    }
    let locked = 0;
    let rejected = 0;
    if (this.session.role === "owner") {
      const r = await this.lockStaffEntries();
      locked = r.locked;
      rejected = r.rejected;
      if (locked || rejected) changed = true;
    }
    this.books = this.assemble();
    return { books: this.books, changed, locked, rejected, needsPick };
  }

  /** Build the live view (DATA_DESIGN §6.1). */
  private assemble(): Books {
    const s = this.session;
    const lists = this.cache.get(s.listsId)?.tabs || {};
    const company = kvToObject<Company>(lists.Company || [], defaultCompany());
    const settings = kvToObject<Settings>(lists.Settings || [], defaultSettings(company.template));
    const books: Books = {
      company,
      settings,
      accounts: parseTab("lists", "Accounts", lists.Accounts),
      contacts: parseTab("lists", "Contacts", lists.Contacts),
      products: parseTab("lists", "Products", lists.Products),
      supplierMemory: parseTab("lists", "SupplierMemory", lists.SupplierMemory),
      users: [],
      journals: [],
      lines: [],
      documents: [],
      docLines: [],
      allocations: [],
      log: [],
    };
    const addTxn = (kind: FileKind, tabs: Record<string, Cell[][]>, filter?: (ids: { journals: Set<string>; docs: Set<string> }) => boolean) => {
      void filter;
      books.journals.push(...parseTab<Journal>(kind, "Journals", tabs.Journals));
      books.lines.push(...parseTab<JournalLine>(kind, "JournalLines", tabs.JournalLines));
      books.documents.push(...parseTab<Document>(kind, "Documents", tabs.Documents));
      books.docLines.push(...parseTab<DocumentLine>(kind, "DocumentLines", tabs.DocumentLines));
      books.allocations.push(...parseTab<Allocation>(kind, "Allocations", tabs.Allocations));
    };
    if (s.role === "staff") {
      const inbox = this.cache.get(s.inboxId)?.tabs || {};
      addTxn("inbox", inbox);
      // Staff see their own history; rejected entries don't count.
      const live = new Set(books.journals.filter((j) => j.status !== "rejected").map((j) => j.journal_id));
      books.lines = books.lines.filter((l) => live.has(l.journal_id));
      return books;
    }
    const main = this.cache.get(s.mainId)?.tabs || {};
    books.users = parseTab<User>("main", "Users", main.Users);
    addTxn("main", main);
    books.log = parseTab("main", "Log", main.Log);
    const inMain = new Set(books.journals.map((j) => j.journal_id));
    const docsInMain = new Set(books.documents.map((d) => d.document_id));
    for (const f of this.files()) {
      if (f.kind !== "inbox") continue;
      const tabs = this.cache.get(f.id)?.tabs;
      if (!tabs) continue;
      const js = parseTab<Journal>("inbox", "Journals", tabs.Journals).filter((j) => j.status === "pending" && !inMain.has(j.journal_id));
      const jIds = new Set(js.map((j) => j.journal_id));
      const ds = parseTab<Document>("inbox", "Documents", tabs.Documents).filter(
        (d) => d.status === "pending" && !docsInMain.has(d.document_id) && (!d.journal_id || jIds.has(d.journal_id)),
      );
      const dIds = new Set(ds.map((d) => d.document_id));
      books.journals.push(...js);
      books.lines.push(...parseTab<JournalLine>("inbox", "JournalLines", tabs.JournalLines).filter((l) => jIds.has(l.journal_id)));
      books.documents.push(...ds);
      books.docLines.push(...parseTab<{ document_id: string }>("inbox", "DocumentLines", tabs.DocumentLines).filter((l) => dIds.has(l.document_id)) as never[]);
      books.allocations.push(...parseTab<Allocation>("inbox", "Allocations", tabs.Allocations).filter((a) => jIds.has(a.payment_journal_id)));
    }
    return books;
  }

  private targetFile(): { id: string; kind: FileKind } {
    return this.session.role === "staff" ? { id: this.session.inboxId, kind: "inbox" } : { id: this.session.mainId, kind: "main" };
  }

  private headers(fileId: string, kind: FileKind, tab: TabName): string[] {
    const rows = this.cache.get(fileId)?.tabs[tab];
    if (rows && rows[0] && rows[0].length) return rows[0].map(String);
    return defFor(kind, tab).cols.map((c) => c[0]);
  }

  private async sheetIds(fileId: string): Promise<Record<string, number>> {
    const c = this.cache.get(fileId);
    if (c?.sheetIds) return c.sheetIds;
    const m = await getSheetMeta(fileId);
    if (c) c.sheetIds = m.sheetIds;
    return m.sheetIds;
  }

  private async appendTo(fileId: string, kind: FileKind, batch: Partial<Batch>) {
    const rowsByTab: Record<string, Cell[][]> = {};
    for (const [field, rows] of Object.entries(batch)) {
      if (!rows || !(rows as unknown[]).length) continue;
      const tab = FIELD_TAB[field];
      const h = this.headers(fileId, kind, tab);
      rowsByTab[tab] = (rows as object[]).map((r) => objectToRow(h, r as Record<string, unknown>));
    }
    if (!Object.keys(rowsByTab).length) return;
    await appendRows(fileId, await this.sheetIds(fileId), rowsByTab);
    // Keep the phone's copy in step without re-reading.
    const c = this.cache.get(fileId);
    if (c) {
      for (const [tab, rows] of Object.entries(rowsByTab)) {
        if (!c.tabs[tab] || !c.tabs[tab].length) c.tabs[tab] = [this.headers(fileId, kind, tab as TabName)];
        c.tabs[tab].push(...rows);
      }
      c.modifiedTime = "";
      await set(fileKey(fileId), c);
    }
  }

  async append(batch: Batch) {
    const t = this.targetFile();
    await this.appendTo(t.id, t.kind, batch);
    this.books = this.assemble();
  }

  async upsert(field: ListField, row: object) {
    const s = this.session;
    const isUsers = field === "users";
    const fileId = isUsers ? s.mainId : s.listsId;
    const kind: FileKind = isUsers ? "main" : "lists";
    const tab = FIELD_TAB[field];
    const fresh = await readTabs(fileId, [tab]);
    const c = this.cache.get(fileId)!;
    c.tabs[tab] = fresh[tab]?.length ? fresh[tab] : [defFor(kind, tab).cols.map((x) => x[0])];
    const headers = c.tabs[tab][0].map(String);
    const key = listKey(field);
    const r = row as Record<string, unknown>;
    const idx = headers.indexOf(key);
    const at = c.tabs[tab].findIndex((x, i) => i > 0 && String(x[idx]) === String(r[key]));
    if (at > 0) {
      const merged = { ...rowToObject(headers, c.tabs[tab][at], defFor(kind, tab)), ...r };
      const values = objectToRow(headers, merged);
      await writeRanges(fileId, [{ range: `${tab}!A${at + 1}:${colLetter(headers.length - 1)}${at + 1}`, values: [values] }]);
      c.tabs[tab][at] = values;
    } else {
      const values = objectToRow(headers, r);
      await appendRows(fileId, await this.sheetIds(fileId), { [tab]: [values] });
      c.tabs[tab].push(values);
    }
    c.modifiedTime = "";
    await set(fileKey(fileId), c);
    this.books = this.assemble();
  }

  private async writeKv(tab: "Company" | "Settings", o: object) {
    const id = this.session.listsId;
    const rows = objectToKv(o);
    await clearRange(id, `${tab}!A1:B500`);
    await writeRanges(id, [{ range: `${tab}!A1:B${rows.length}`, values: rows }]);
    const c = this.cache.get(id)!;
    c.tabs[tab] = rows;
    c.modifiedTime = "";
    await set(fileKey(id), c);
    this.books = this.assemble();
  }

  saveCompany(c: Company) {
    return this.writeKv("Company", c);
  }

  saveSettings(s: Settings) {
    return this.writeKv("Settings", s);
  }

  async upload(blob: Blob, name: string): Promise<string> {
    const id = await uploadFile(blob, name, this.session.attachmentsFolderId);
    if (this.session.role === "staff" && this.session.ownerEmail) await share(id, this.session.ownerEmail, "reader").catch(() => undefined);
    return id;
  }

  async attachmentUrl(id: string) {
    try {
      return URL.createObjectURL(await downloadFile(id));
    } catch {
      return null;
    }
  }

  async getPrivate(): Promise<PrivateSettings> {
    if (this.session.role !== "owner" || !this.session.privateFileId) return defaultPrivate();
    try {
      const b = await downloadFile(this.session.privateFileId);
      return { ...defaultPrivate(), ...JSON.parse(await b.text()) };
    } catch {
      return defaultPrivate();
    }
  }

  async setPrivate(p: PrivateSettings) {
    if (this.session.role !== "owner") return;
    await updateFileContent(this.session.privateFileId, new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }));
  }

  sheetUrl() {
    const id = this.session.role === "staff" ? this.session.inboxId : this.session.mainId;
    return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : null;
  }

  /** Staff withdraw a pending entry; owner marks rows locked / rejected. */
  async updateInboxStatus(userId: string, u: { journalIds: string[]; documentIds: string[]; status: "locked" | "rejected"; reason?: string }) {
    const inboxId = this.session.role === "staff" ? this.session.inboxId : this.books?.users.find((x) => x.user_id === userId)?.inbox_file_id;
    if (!inboxId) return;
    const c = this.cache.get(inboxId);
    if (!c) return;
    const data: { range: string; values: Cell[][] }[] = [];
    const at = nowISO();
    const mark = (tab: "Journals" | "Documents", key: string, ids: string[]) => {
      const rows = c.tabs[tab];
      if (!rows?.length) return;
      const h = rows[0].map(String);
      const ki = h.indexOf(key);
      const si = h.indexOf("status");
      const ri = h.indexOf("reject_reason");
      const ui = h.indexOf("updated_at");
      const li = h.indexOf("locked_at");
      const want = new Set(ids);
      rows.forEach((r, i) => {
        if (i === 0 || !want.has(String(r[ki]))) return;
        const put = (col: number, v: string) => {
          if (col < 0) return;
          r[col] = v;
          data.push({ range: `${tab}!${colLetter(col)}${i + 1}`, values: [[v]] });
        };
        put(si, u.status);
        if (u.status === "rejected") put(ri, u.reason || "");
        if (u.status === "locked") put(li, at);
        put(ui, at);
      });
    };
    mark("Journals", "journal_id", u.journalIds);
    mark("Documents", "document_id", u.documentIds);
    await writeRanges(inboxId, data);
    c.modifiedTime = "";
    await set(fileKey(inboxId), c);
    this.books = this.assemble();
  }

  /** DATA_DESIGN §6 — copy checked staff entries into the Main Books with the same IDs. */
  private async lockStaffEntries(): Promise<{ locked: number; rejected: number }> {
    const s = this.session;
    const main = this.cache.get(s.mainId);
    const lists = this.cache.get(s.listsId);
    if (!main || !lists) return { locked: 0, rejected: 0 };
    const accounts = new Map(parseTab<{ code: string; hidden: boolean }>("lists", "Accounts", lists.tabs.Accounts).map((a) => [a.code, a]));
    const contacts = new Set(parseTab<{ contact_id: string }>("lists", "Contacts", lists.tabs.Contacts).map((c) => c.contact_id));
    const mainJ = new Set(parseTab<Journal>("main", "Journals", main.tabs.Journals).map((j) => j.journal_id));
    const mainDocs = parseTab<Document>("main", "Documents", main.tabs.Documents);
    const mainD = new Set(mainDocs.map((d) => d.document_id));
    const usedNumbers = new Set(mainDocs.map((d) => d.doc_number).filter(Boolean));
    const users = parseTab<User>("main", "Users", main.tabs.Users);
    let locked = 0;
    let rejected = 0;
    for (const u of users) {
      if (u.role !== "staff" || !u.inbox_file_id) continue;
      const c = this.cache.get(u.inbox_file_id);
      if (!c) continue;
      const js = parseTab<Journal>("inbox", "Journals", c.tabs.Journals).filter((j) => j.status === "pending");
      const ds = parseTab<Document>("inbox", "Documents", c.tabs.Documents).filter((d) => d.status === "pending");
      if (!js.length && !ds.length) continue;
      const allLines = parseTab<JournalLine>("inbox", "JournalLines", c.tabs.JournalLines);
      const allDocLines = parseTab<{ document_id: string; line_id: string }>("inbox", "DocumentLines", c.tabs.DocumentLines);
      const allAlloc = parseTab<Allocation>("inbox", "Allocations", c.tabs.Allocations);
      const slot = Number(u.series_slot) || 0;
      const batch: Batch = { journals: [], lines: [], documents: [], docLines: [], allocations: [], log: [] };
      const ok = { j: [] as string[], d: [] as string[] };
      const bad = { j: [] as string[], d: [] as string[], reason: "" };
      const at = nowISO();
      const docByJournal = new Map(ds.filter((d) => d.journal_id).map((d) => [d.journal_id, d]));
      const reject = (j: Journal | null, d: Document | null, reason: string) => {
        if (j) bad.j.push(j.journal_id);
        if (d) bad.d.push(d.document_id);
        bad.reason = reason;
        rejected++;
      };
      for (const j of js) {
        const lines = allLines.filter((l) => l.journal_id === j.journal_id);
        const doc = docByJournal.get(j.journal_id) || null;
        if (mainJ.has(j.journal_id)) {
          ok.j.push(j.journal_id);
          if (doc) ok.d.push(doc.document_id);
          continue; // already copied (idempotent)
        }
        if (!isBalanced(lines.map((l) => ({ dr: l.debit_sen, cr: l.credit_sen })))) {
          reject(j, doc, "Amounts don't balance");
          continue;
        }
        if (lines.some((l) => !accounts.has(l.account_code) || accounts.get(l.account_code)!.hidden)) {
          reject(j, doc, "Category no longer exists");
          continue;
        }
        if ([j.contact_id, ...lines.map((l) => l.contact_id)].some((cId) => cId && !contacts.has(cId))) {
          reject(j, doc, "Customer or supplier not found");
          continue;
        }
        if (doc && doc.doc_number) {
          const n = Number(doc.doc_number.split("-").pop());
          if (n <= slot * 1000 || n >= slot * 1000 + 1000 || usedNumbers.has(doc.doc_number)) {
            reject(j, doc, "Document number already used");
            continue;
          }
          usedNumbers.add(doc.doc_number);
        }
        batch.journals.push({ ...j, locked_at: at });
        batch.lines.push(...lines);
        let allocs = allAlloc.filter((a) => a.payment_journal_id === j.journal_id);
        if (j.entry_type === "E03" && !allocs.length && j.contact_id) {
          const amount = lines.filter((l) => l.account_code === "1100").reduce((a, l) => a + l.credit_sen, 0);
          const live = this.assemble();
          allocs = allocateOldestFirst(openItems(live, "INV", at.slice(0, 10)), j.contact_id, amount).map((x) => ({
            allocation_id: ulid(), payment_journal_id: j.journal_id, document_id: x.document_id, amount_sen: x.amount, created_at: at, created_by: s.userId,
          }));
        }
        batch.allocations.push(...allocs);
        if (doc && !mainD.has(doc.document_id)) {
          batch.documents.push({ ...doc, locked_at: at });
          batch.docLines.push(...(allDocLines.filter((l) => l.document_id === doc.document_id) as never[]));
          ok.d.push(doc.document_id);
        }
        ok.j.push(j.journal_id);
        locked++;
      }
      // Documents with no journal (DO, QT).
      for (const d of ds) {
        if (d.journal_id || ok.d.includes(d.document_id) || bad.d.includes(d.document_id)) continue;
        if (!mainD.has(d.document_id)) {
          if (usedNumbers.has(d.doc_number)) {
            reject(null, d, "Document number already used");
            continue;
          }
          usedNumbers.add(d.doc_number);
          batch.documents.push({ ...d, locked_at: at });
          batch.docLines.push(...(allDocLines.filter((l) => l.document_id === d.document_id) as never[]));
        }
        ok.d.push(d.document_id);
        locked++;
      }
      batch.log.push({ log_id: ulid(), at, user_id: s.userId, action: "lock", entity: "inbox", entity_id: u.user_id, details: JSON.stringify({ locked: ok.j.length + ok.d.length, rejected: bad.j.length + bad.d.length }) });
      await this.appendTo(s.mainId, "main", batch); // step 3
      if (ok.j.length || ok.d.length) await this.updateInboxStatus(u.user_id, { journalIds: ok.j, documentIds: ok.d, status: "locked" }); // step 4
      if (bad.j.length || bad.d.length) await this.updateInboxStatus(u.user_id, { journalIds: bad.j, documentIds: bad.d, status: "rejected", reason: bad.reason });
    }
    return { locked, rejected };
  }
}

export async function saveSession(s: GoogleSession) {
  await set("session", s);
}

export async function findOwnerBooks(): Promise<string | null> {
  const f = await findFiles(`properties has { key='myaccount' and value='main_books' }`);
  return f[0]?.id || null;
}

export async function findStaffInbox(email: string): Promise<string | null> {
  const f = await findFiles(`properties has { key='myaccount' and value='inbox' }`);
  const mine = f.find((x) => x.properties?.user_email?.toLowerCase() === email.toLowerCase());
  return mine?.id || null;
}
