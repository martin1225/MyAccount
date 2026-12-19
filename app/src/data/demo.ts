// Sample books for "Try it first" — Aisyah's home bakery (ACCOUNTING_DESIGN §8), moved to this month.
import type { Books, Contact, Product, Lang } from "../domain/types";
import { templateAccounts } from "../domain/coa";
import { buildJournal, type EntryInput } from "../domain/journal";
import { issueDocument, billDocument, receiptDocument } from "../domain/documents";
import { defaultCompany, defaultSettings } from "./defaults";
import { addDays, monthStart, nowISO, todayMY, ulid } from "../lib/util";
import { mergeBatch } from "./store";

export function demoBooks(userId: string, lang: Lang): Books {
  const start = monthStart(todayMY());
  const day = (n: number) => {
    const d = addDays(start, n - 1);
    return d > todayMY() ? todayMY() : d;
  };
  const at = nowISO();
  const contact = (name: string, kind: Contact["kind"]): Contact => ({
    contact_id: ulid(), kind, name, phone: "", email: "", address: "", tin: "", id_or_brn: "", sst_no: "",
    payment_terms_days: "", default_account_code: kind === "supplier" ? "5020" : "", hidden: false,
    created_by: userId, created_at: at, updated_by: userId, updated_at: at,
  });
  const cafe = contact("Café Seri Murni", "customer");
  const pack = contact("Kotak Pack Supplies", "supplier");
  const product = (name: string, price: number): Product => ({
    product_id: ulid(), name, unit: "pcs", price_sen: price, taxable: true, sales_account_code: "4000", hidden: false,
    created_by: userId, created_at: at, updated_by: userId, updated_at: at,
  });
  let books: Books = {
    company: { ...defaultCompany(), name: "Aisyah Bakes", structure: "sole", template: "home", start_date: start, city: "Shah Alam", phone: "012-345 6789" },
    settings: defaultSettings("home", lang),
    accounts: templateAccounts("home", "sole"),
    contacts: [cafe, pack],
    products: [product("Chocolate cake (1 kg)", 8500), product("Butter cookies (jar)", 2500)],
    supplierMemory: [],
    users: [{ user_id: userId, name: "Aisyah", email: "", role: "owner", series_slot: 0, inbox_file_id: "", attachments_folder_id: "", status: "active", invited_at: at, removed_at: "" }],
    journals: [], lines: [], documents: [], docLines: [], allocations: [], log: [],
  };
  const meta = { userId, source: "owner" };
  const post = (i: EntryInput) => {
    const j = buildJournal(i, "sole", meta);
    books = mergeBatch(books, j);
    return j.journal;
  };
  const RM = (n: number) => n * 100;
  post({ type: "E00", date: day(1), description: "Starting the business", amountSen: 0, manual: [
    { code: "1000", dr: RM(500), cr: 0 }, { code: "1010", dr: RM(2000), cr: 0 }, { code: "3000", dr: 0, cr: RM(2500) },
  ] });
  post({ type: "E09", date: day(2), description: "Oven", amountSen: RM(1500), moneyCode: "1010", accountCode: "1511" });
  post({ type: "E05", date: day(5), description: "Flour, butter, eggs", amountSen: RM(400), moneyCode: "1010", accountCode: "5000" });
  const ctx = { settings: books.settings, structure: "sole" as const, sstOn: false, slot: 0, meta, defaultTerms: 30 };
  const cs = issueDocument({ doc_type: "CS", doc_date: day(8), contact_id: "", discount_sen: 0, notes: "", language: lang, paidInCash: true, moneyCode: "1000",
    lines: [{ description: "Cakes and cookies (pasar malam)", qty: 1, unit_price_sen: RM(650), account_code: "4000" }] }, { ...ctx, usedNumbers: [] });
  books = mergeBatch(books, cs);
  const inv = issueDocument({ doc_type: "INV", doc_date: day(10), contact_id: cafe.contact_id, discount_sen: 0, notes: "", language: lang,
    lines: [{ product_id: books.products[0].product_id, description: "Chocolate cake (1 kg)", qty: 12, unit_price_sen: RM(100), account_code: "4000" }] },
  { ...ctx, usedNumbers: [] });
  books = mergeBatch(books, inv);
  post({ type: "E01", date: day(15), description: "Shopee payout", amountSen: RM(800), feesSen: RM(120), moneyCode: "1010", accountCode: "4020" });
  const bill = post({ type: "E07", date: day(18), description: "Cake boxes", amountSen: RM(150), accountCode: "5020", contactId: pack.contact_id });
  books = mergeBatch(books, { journals: [], lines: [], docLines: [], allocations: [], log: [],
    documents: [billDocument(bill.journal_id, day(18), addDays(day(18), 30), pack.contact_id, RM(150), "KP-0912", meta)] });
  const pay = post({ type: "E03", date: day(20), description: "Café Seri Murni paid", amountSen: RM(700), moneyCode: "1010", contactId: cafe.contact_id });
  const or = receiptDocument(pay.journal_id, day(20), cafe.contact_id, RM(700), { settings: books.settings, slot: 0, usedNumbers: [], meta }, lang);
  books = mergeBatch(books, { journals: [], lines: [], docLines: [], log: [], documents: [or],
    allocations: [{ allocation_id: ulid(), payment_journal_id: pay.journal_id, document_id: inv.document.document_id, amount_sen: RM(700), created_at: at, created_by: userId }] });
  post({ type: "E12", date: day(22), description: "Personal use", amountSen: RM(300), moneyCode: "1010" });
  post({ type: "E11", date: day(28), description: "Facebook ads (personal card)", amountSen: RM(100), accountCode: "6300" });
  return books;
}
