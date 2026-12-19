import { describe, expect, it } from "vitest";
import { templateAccounts } from "./coa";
import { buildJournal, buildReversal, isBalanced, legsFor, type EntryInput } from "./journal";
import { balanceSheet, cashFlow, openItems, profitLoss, trialBalance, allocateOldestFirst } from "./reports";
import { computeTotals, issueDocument, nextDocNumber } from "./documents";
import { defaultSettings, defaultCompany } from "../data/defaults";
import type { Books, Batch } from "./types";

const RM = (n: number) => Math.round(n * 100);

function emptyBooks(): Books {
  return {
    company: { ...defaultCompany(), name: "Aisyah Bakes", structure: "sole", template: "home" },
    settings: defaultSettings("home"),
    accounts: templateAccounts("home", "sole"),
    contacts: [],
    products: [],
    supplierMemory: [],
    users: [],
    journals: [],
    lines: [],
    documents: [],
    docLines: [],
    allocations: [],
    log: [],
  };
}

function add(b: Books, batch: Batch) {
  b.journals.push(...batch.journals);
  b.lines.push(...batch.lines);
  b.documents.push(...batch.documents);
  b.docLines.push(...batch.docLines);
  b.allocations.push(...batch.allocations);
}

const meta = { userId: "u1", source: "owner" };

function post(b: Books, input: EntryInput) {
  const j = buildJournal(input, "sole", meta);
  add(b, j);
  return j.journal;
}

/** ACCOUNTING_DESIGN §8 — Aisyah's home bakery, December 2026. */
function aisyah(): Books {
  const b = emptyBooks();
  const cafe = "CAFE";
  const pack = "PACK";
  post(b, {
    type: "E00", date: "2026-12-01", description: "Opening", amountSen: 0,
    manual: [
      { code: "1000", dr: RM(500), cr: 0 },
      { code: "1010", dr: RM(2000), cr: 0 },
      { code: "3000", dr: 0, cr: RM(2500) },
    ],
  });
  post(b, { type: "E09", date: "2026-12-02", description: "Oven", amountSen: RM(1500), moneyCode: "1010", accountCode: "1511" });
  post(b, { type: "E05", date: "2026-12-05", description: "Ingredients", amountSen: RM(400), moneyCode: "1010", accountCode: "5000" });
  post(b, { type: "E01", date: "2026-12-08", description: "Cakes", amountSen: RM(650), moneyCode: "1000", accountCode: "4000" });
  const inv = issueDocument(
    { doc_type: "INV", doc_date: "2026-12-10", contact_id: cafe, discount_sen: 0, notes: "", language: "en",
      lines: [{ description: "Cakes", qty: 1, unit_price_sen: RM(1200), account_code: "4000" }] },
    { settings: b.settings, structure: "sole", sstOn: false, slot: 0, usedNumbers: [], meta, defaultTerms: 30 },
  );
  add(b, inv);
  post(b, { type: "E01", date: "2026-12-15", description: "Shopee payout", amountSen: RM(800), feesSen: RM(120), moneyCode: "1010", accountCode: "4020" });
  post(b, { type: "E07", date: "2026-12-18", description: "Packaging bill", amountSen: RM(150), accountCode: "5020", contactId: pack });
  const pay = post(b, { type: "E03", date: "2026-12-20", description: "Café paid", amountSen: RM(700), moneyCode: "1010", contactId: cafe });
  b.allocations.push({ allocation_id: "A1", payment_journal_id: pay.journal_id, document_id: inv.document.document_id, amount_sen: RM(700), created_at: "", created_by: "u1" });
  post(b, { type: "E12", date: "2026-12-22", description: "Personal", amountSen: RM(300), moneyCode: "1010" });
  post(b, { type: "E11", date: "2026-12-28", description: "Facebook ads", amountSen: RM(100), accountCode: "6300" });
  return b;
}

describe("golden test — ACCOUNTING_DESIGN §8", () => {
  const b = aisyah();
  const dec = { from: "2026-12-01", to: "2026-12-31" };

  it("trial balance 5,400 = 5,400", () => {
    const tb = trialBalance(b, "2026-12-31");
    expect(tb.debit).toBe(RM(5400));
    expect(tb.credit).toBe(RM(5400));
    const get = (c: string) => tb.rows.find((r) => r.code === c)!;
    expect(get("1000").debit).toBe(RM(1150));
    expect(get("1010").debit).toBe(RM(1180));
    expect(get("1100").debit).toBe(RM(500));
    expect(get("3000").credit).toBe(RM(2600));
    expect(get("4000").credit).toBe(RM(1850));
  });

  it("profit 1,880, gross margin 79%", () => {
    const pl = profitLoss(b, dec);
    expect(pl.totalRevenue).toBe(RM(2650));
    expect(pl.totalCost).toBe(RM(550));
    expect(pl.grossProfit).toBe(RM(2100));
    expect(pl.totalExpense).toBe(RM(220));
    expect(pl.netProfit).toBe(RM(1880));
    expect(Math.round((pl.grossMarginBp || 0) / 100)).toBe(79);
  });

  it("balance sheet 4,330 and balances", () => {
    const bs = balanceSheet(b, "2026-12-31", 1);
    expect(bs.totalAssets).toBe(RM(4330));
    expect(bs.totalLiabilities).toBe(RM(150));
    expect(bs.profitThisYear).toBe(RM(1880));
    expect(bs.balanced).toBe(true);
  });

  it("cash flow 1,630 / -1,500 / 2,200 = 2,330", () => {
    const cf = cashFlow(b, dec);
    expect(cf.parts.customers).toBe(RM(2150));
    expect(cf.parts.purchases).toBe(RM(-520));
    expect(cf.operating).toBe(RM(1630));
    expect(cf.investing).toBe(RM(-1500));
    expect(cf.financing).toBe(RM(2200));
    expect(cf.closing).toBe(RM(2330));
    expect(cf.balanced).toBe(true);
  });

  it("café still owes RM500", () => {
    const items = openItems(b, "INV", "2026-12-31");
    expect(items).toHaveLength(1);
    expect(items[0].outstanding).toBe(RM(500));
    expect(items[0].bucket).toBe("notDue");
    expect(items[0].doc.doc_number).toBe("INV-2612-0001");
  });

  it("void cancels a journal exactly", () => {
    const b2 = aisyah();
    const j = b2.journals.find((x) => x.description === "Ingredients")!;
    add(b2, buildReversal(j, b2.lines, "2026-12-31", "wrong", meta));
    expect(profitLoss(b2, dec).netProfit).toBe(RM(1880 + 400));
    expect(trialBalance(b2, "2026-12-31").debit).toBe(trialBalance(b2, "2026-12-31").credit);
  });
});

describe("entry rules", () => {
  it("Grab sale with commission", () => {
    const legs = legsFor({ type: "E01", date: "2026-12-01", description: "", amountSen: RM(100), feesSen: RM(30), moneyCode: "1010", accountCode: "4030" }, "sole");
    expect(legs).toEqual([
      { code: "1010", dr: RM(70), cr: 0, contact: "" },
      { code: "6200", dr: RM(30), cr: 0, contact: "" },
      { code: "4030", dr: 0, cr: RM(100), contact: "" },
    ]);
  });

  it("split payment", () => {
    const legs = legsFor({ type: "E01", date: "", description: "", amountSen: RM(800), accountCode: "4000", splits: [{ code: "1000", sen: RM(420) }, { code: "1010", sen: RM(380) }] }, "sole");
    expect(isBalanced(legs)).toBe(true);
  });

  it("Sdn Bhd owner money goes to 2200", () => {
    const legs = legsFor({ type: "E10", date: "", description: "", amountSen: RM(1000), moneyCode: "1010" }, "sdn");
    expect(legs[1].code).toBe("2200");
  });

  it("loan repayment splits interest", () => {
    const legs = legsFor({ type: "E14", date: "", description: "", amountSen: RM(1000), interestSen: RM(80), moneyCode: "1010" }, "sole");
    expect(legs.map((l) => [l.code, l.dr, l.cr])).toEqual([
      ["2500", RM(920), 0],
      ["6900", RM(80), 0],
      ["1010", 0, RM(1000)],
    ]);
  });

  it("refuses unbalanced manual journal", () => {
    expect(() => buildJournal({ type: "E16", date: "", description: "", amountSen: 0, manual: [{ code: "6000", dr: 100, cr: 0 }, { code: "1000", dr: 0, cr: 90 }] }, "sole", meta)).toThrow();
  });

  it("requires a contact on receivables", () => {
    expect(() => buildJournal({ type: "E07", date: "", description: "", amountSen: 100, accountCode: "6000" }, "sole", meta)).toThrow();
  });
});

describe("documents", () => {
  const s = defaultSettings("fnb");

  it("numbers follow each person's series", () => {
    expect(nextDocNumber("INV", "2026-12-05", 0, [])).toBe("INV-2612-0001");
    expect(nextDocNumber("INV", "2026-12-05", 0, ["INV-2612-0001", "INV-2612-0002", "INV-2612-1001"])).toBe("INV-2612-0003");
    expect(nextDocNumber("INV", "2026-12-05", 1, ["INV-2612-0001", "INV-2612-1001"])).toBe("INV-2612-1002");
    expect(nextDocNumber("INV", "2027-01-02", 0, ["INV-2612-0009"])).toBe("INV-2701-0001");
    expect(nextDocNumber("CS", "2026-12-05", 2, [])).toBe("CS-2612-2001");
  });

  it("SST 6% exclusive and cash rounding", () => {
    const t = computeTotals({ doc_type: "CS", paidInCash: true, discount_sen: 0, lines: [{ description: "Nasi lemak", qty: 3, unit_price_sen: 733, account_code: "4000" }] }, s, true);
    expect(t.subtotal).toBe(2199);
    expect(t.tax).toBe(132);
    expect(t.total % 5).toBe(0);
    expect(t.total).toBe(2330);
    expect(t.rounding).toBe(-1);
  });

  it("SST inclusive works backwards", () => {
    const t = computeTotals({ doc_type: "INV", discount_sen: 0, lines: [{ description: "x", qty: 1, unit_price_sen: 10600, account_code: "4000" }] }, { ...s, prices_include_sst: true }, true);
    expect(t.tax).toBe(600);
    expect(t.subtotal).toBe(10000);
    expect(t.total).toBe(10600);
  });

  it("cash sale with SST and rounding balances", () => {
    const r = issueDocument(
      { doc_type: "CS", doc_date: "2026-12-05", contact_id: "", discount_sen: 100, paidInCash: true, moneyCode: "1000", notes: "", language: "en",
        lines: [{ description: "Meal", qty: 2, unit_price_sen: 1299, account_code: "4000" }] },
      { settings: s, structure: "sole", sstOn: true, slot: 0, usedNumbers: [], meta, defaultTerms: 30 },
    );
    const d = r.lines.reduce((a, l) => a + l.debit_sen, 0);
    const c = r.lines.reduce((a, l) => a + l.credit_sen, 0);
    expect(d).toBe(c);
    expect(r.document.total_sen % 5).toBe(0);
  });

  it("allocates to the oldest invoice first", () => {
    const b = aisyah();
    const items = openItems(b, "INV", "2026-12-31");
    expect(allocateOldestFirst(items, "CAFE", RM(800))).toEqual([{ document_id: items[0].doc.document_id, amount: RM(500) }]);
  });
});
