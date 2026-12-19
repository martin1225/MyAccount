// Demo mode: everything stays on this phone (IndexedDB). No Google account needed.
import { del, get, set } from "idb-keyval";
import type { Batch, Books, Company, Settings } from "../domain/types";
import { defaultPrivate, mergeBatch, upsertInBooks, type ListField, type PrivateSettings, type Store } from "./store";
import { ulid } from "../lib/util";

const BOOKS = "demo:books";
const PRIVATE = "demo:private";

export class LocalStore implements Store {
  readonly mode = "demo" as const;
  readonly role = "owner" as const;
  readonly slot = 0;
  readonly inbox = false;
  private books: Books | null = null;

  constructor(readonly userId: string) {}

  async load(): Promise<Books | null> {
    this.books = ((await get(BOOKS)) as Books | undefined) || null;
    return this.books;
  }

  async init(books: Books): Promise<void> {
    this.books = books;
    await set(BOOKS, books);
  }

  async refresh() {
    const books = (await this.load())!;
    return { books, changed: false };
  }

  private async save(b: Books) {
    this.books = b;
    await set(BOOKS, b);
  }

  async append(batch: Batch) {
    await this.save(mergeBatch(this.books!, batch));
  }

  async upsert(field: ListField, row: object) {
    await this.save(upsertInBooks(this.books!, field, row));
  }

  async saveCompany(c: Company) {
    await this.save({ ...this.books!, company: c });
  }

  async saveSettings(s: Settings) {
    await this.save({ ...this.books!, settings: s });
  }

  async upload(blob: Blob): Promise<string> {
    const id = "local-" + ulid();
    await set("demo:att:" + id, blob);
    return id;
  }

  async attachmentUrl(id: string) {
    const blob = (await get("demo:att:" + id)) as Blob | undefined;
    return blob ? URL.createObjectURL(blob) : null;
  }

  async getPrivate(): Promise<PrivateSettings> {
    return ((await get(PRIVATE)) as PrivateSettings | undefined) || defaultPrivate();
  }

  async setPrivate(p: PrivateSettings) {
    await set(PRIVATE, p);
  }

  sheetUrl() {
    return null;
  }

  static async wipe() {
    await del(BOOKS);
    await del(PRIVATE);
  }
}
