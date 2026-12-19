// Reports (ACCOUNTING_DESIGN §7). Pure functions over journal lines.
import type { Account, Allocation, Books, Document, Journal, JournalLine } from "./types";
import { classOf, isMoneyCode } from "./coa";
import { daysBetween, shiftMonth } from "../lib/util";
import { isTransfer, voidedIds } from "./journal";

export interface Period {
  from: string; // inclusive
  to: string; // inclusive
}

type LineWithDate = JournalLine & { date: string };

export function datedLines(books: Pick<Books, "journals" | "lines">): LineWithDate[] {
  const date = new Map(books.journals.map((j) => [j.journal_id, j.date]));
  const out: LineWithDate[] = [];
  for (const l of books.lines) {
    const d = date.get(l.journal_id);
    if (d) out.push({ ...l, date: d });
  }
  return out;
}

/** Debit − credit per account for lines in [from, to]. */
export function netByAccount(lines: LineWithDate[], from: string | null, to: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lines) {
    if (l.date > to) continue;
    if (from && l.date < from) continue;
    m.set(l.account_code, (m.get(l.account_code) || 0) + l.debit_sen - l.credit_sen);
  }
  return m;
}

export interface Row {
  code: string;
  amount: number; // positive in the section's natural direction
}

export interface ProfitLoss {
  revenue: Row[];
  cost: Row[];
  expense: Row[];
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  totalExpense: number;
  netProfit: number;
  grossMarginBp: number | null;
  foodCostBp: number | null;
}

function rows(net: Map<string, number>, cls: string, sign: 1 | -1): Row[] {
  const out: Row[] = [];
  for (const [code, v] of net) if (classOf(code) === cls && v !== 0) out.push({ code, amount: sign * v });
  return out.sort((a, b) => a.code.localeCompare(b.code));
}

const sum = (r: Row[]) => r.reduce((s, x) => s + x.amount, 0);

export function profitLoss(books: Pick<Books, "journals" | "lines">, p: Period, template = "home"): ProfitLoss {
  const net = netByAccount(datedLines(books), p.from, p.to);
  const revenue = rows(net, "revenue", -1);
  const cost = rows(net, "cost", 1);
  const expense = rows(net, "expense", 1);
  const totalRevenue = sum(revenue);
  const totalCost = sum(cost);
  const totalExpense = sum(expense);
  const grossProfit = totalRevenue - totalCost;
  let foodCostBp: number | null = null;
  if (template === "fnb") {
    const g = (c: string) => net.get(c) || 0;
    const food = g("5000") + g("5010") + g("5020");
    const sales = -(g("4000") + g("4010") + g("4020") + g("4030"));
    foodCostBp = sales > 0 ? Math.round((food / sales) * 10000) : null;
  }
  return {
    revenue,
    cost,
    expense,
    totalRevenue,
    totalCost,
    grossProfit,
    totalExpense,
    netProfit: grossProfit - totalExpense,
    grossMarginBp: totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 10000) : null,
    foodCostBp,
  };
}

export interface BalanceSheet {
  money: Row[];
  otherAssets: Row[];
  liabilities: Row[];
  equity: Row[]; // capital, opening balance, drawings (negative), director etc.
  accumulatedProfit: number;
  profitThisYear: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  balanced: boolean;
}

/** Start of the financial year containing `date`. */
export function fyStart(date: string, fyStartMonth = 1): string {
  const [y, m] = date.split("-").map(Number);
  const startYear = m >= fyStartMonth ? y : y - 1;
  return `${startYear}-${String(fyStartMonth).padStart(2, "0")}-01`;
}

export function balanceSheet(books: Pick<Books, "journals" | "lines">, asAt: string, fyStartMonth = 1): BalanceSheet {
  const lines = datedLines(books);
  const net = netByAccount(lines, null, asAt);
  const fy = fyStart(asAt, fyStartMonth);
  const plNet = (from: string | null, to: string) => {
    const n = netByAccount(lines, from, to);
    let v = 0;
    for (const [code, x] of n) {
      const c = classOf(code);
      if (c === "revenue" || c === "cost" || c === "expense") v -= x;
    }
    return v;
  };
  const dayBefore = (d: string) => {
    const t = new Date(d + "T00:00:00Z");
    t.setUTCDate(t.getUTCDate() - 1);
    return t.toISOString().slice(0, 10);
  };
  const accumulatedProfit = plNet(null, dayBefore(fy));
  const profitThisYear = plNet(fy, asAt);

  const money: Row[] = [];
  const otherAssets: Row[] = [];
  const liabilities: Row[] = [];
  const equity: Row[] = [];
  for (const [code, v] of net) {
    if (v === 0) continue;
    const c = classOf(code);
    if (c === "asset") (isMoneyCode(code) ? money : otherAssets).push({ code, amount: v });
    else if (c === "liability") liabilities.push({ code, amount: -v });
    else if (c === "equity" && code !== "3900") equity.push({ code, amount: -v });
  }
  for (const r of [money, otherAssets, liabilities, equity]) r.sort((a, b) => a.code.localeCompare(b.code));
  const totalAssets = sum(money) + sum(otherAssets);
  const totalLiabilities = sum(liabilities);
  const totalEquity = sum(equity) + accumulatedProfit + profitThisYear;
  return {
    money,
    otherAssets,
    liabilities,
    equity,
    accumulatedProfit,
    profitThisYear,
    totalAssets,
    totalLiabilities,
    totalEquity,
    balanced: totalAssets === totalLiabilities + totalEquity,
  };
}

export type CfLine =
  | "customers"
  | "purchases"
  | "sst"
  | "otherOp"
  | "equipmentBought"
  | "equipmentSold"
  | "ownerIn"
  | "ownerOut"
  | "loansIn"
  | "loansOut";

export interface CashFlow {
  parts: Record<CfLine, number>;
  operating: number;
  investing: number;
  financing: number;
  netChange: number;
  opening: number;
  closing: number;
  balanced: boolean;
}

export function cashFlow(books: Pick<Books, "journals" | "lines" | "accounts">, p: Period): CashFlow {
  const parts: Record<CfLine, number> = {
    customers: 0, purchases: 0, sst: 0, otherOp: 0,
    equipmentBought: 0, equipmentSold: 0, ownerIn: 0, ownerOut: 0, loansIn: 0, loansOut: 0,
  };
  const group = new Map<string, string>(books.accounts.map((a) => [a.code, a.cf_group]));
  const byJournal = new Map<string, JournalLine[]>();
  for (const l of books.lines) {
    const arr = byJournal.get(l.journal_id);
    if (arr) arr.push(l);
    else byJournal.set(l.journal_id, [l]);
  }
  for (const j of books.journals) {
    if (j.date < p.from || j.date > p.to) continue;
    const ls = byJournal.get(j.journal_id) || [];
    if (!ls.some((l) => isMoneyCode(l.account_code))) continue;
    if (isTransfer(ls)) continue;
    for (const l of ls) {
      if (isMoneyCode(l.account_code)) continue;
      const effect = l.credit_sen - l.debit_sen; // opposite of the line's own amount
      const code = l.account_code;
      const c = classOf(code);
      const g = group.get(code) || (c === "asset" && code >= "1500" ? "inv" : "op");
      if (g === "inv") {
        if (effect < 0) parts.equipmentBought += effect;
        else parts.equipmentSold += effect;
      } else if (g === "fin") {
        if (code === "2500") {
          if (effect > 0) parts.loansIn += effect;
          else parts.loansOut += effect;
        } else if (effect > 0) parts.ownerIn += effect;
        else parts.ownerOut += effect;
      } else if (code === "2100") parts.sst += effect;
      else if (c === "revenue" || code === "1100" || code === "2150") parts.customers += effect;
      else if (c === "cost" || c === "expense" || code === "2000" || code === "2050") parts.purchases += effect;
      else parts.otherOp += effect;
    }
  }
  const operating = parts.customers + parts.purchases + parts.sst + parts.otherOp;
  const investing = parts.equipmentBought + parts.equipmentSold;
  const financing = parts.ownerIn + parts.ownerOut + parts.loansIn + parts.loansOut;
  const lines = datedLines(books);
  const moneyTotal = (to: string, from: string | null = null) => {
    let v = 0;
    for (const [code, x] of netByAccount(lines, from, to)) if (isMoneyCode(code)) v += x;
    return v;
  };
  const dayBefore = (() => {
    const t = new Date(p.from + "T00:00:00Z");
    t.setUTCDate(t.getUTCDate() - 1);
    return t.toISOString().slice(0, 10);
  })();
  const opening = moneyTotal(dayBefore);
  const closing = moneyTotal(p.to);
  const netChange = operating + investing + financing;
  return { parts, operating, investing, financing, netChange, opening, closing, balanced: opening + netChange === closing };
}

export interface TrialRow {
  code: string;
  debit: number;
  credit: number;
}

export function trialBalance(books: Pick<Books, "journals" | "lines">, asAt: string): { rows: TrialRow[]; debit: number; credit: number } {
  const net = netByAccount(datedLines(books), null, asAt);
  const rowsOut: TrialRow[] = [];
  let d = 0;
  let c = 0;
  for (const [code, v] of [...net].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (v === 0) continue;
    if (v > 0) {
      rowsOut.push({ code, debit: v, credit: 0 });
      d += v;
    } else {
      rowsOut.push({ code, debit: 0, credit: -v });
      c += -v;
    }
  }
  return { rows: rowsOut, debit: d, credit: c };
}

export interface LedgerRow {
  journal: Journal;
  line: JournalLine;
  balance: number; // in the account's normal direction
}

export function ledger(books: Pick<Books, "journals" | "lines">, code: string, p: Period, sign: 1 | -1) {
  const lines = datedLines(books).filter((l) => l.account_code === code);
  const jmap = new Map(books.journals.map((j) => [j.journal_id, j]));
  let opening = 0;
  for (const l of lines) if (l.date < p.from) opening += sign * (l.debit_sen - l.credit_sen);
  let bal = opening;
  const rowsOut: LedgerRow[] = [];
  const inRange = lines
    .filter((l) => l.date >= p.from && l.date <= p.to)
    .sort((a, b) => (a.date === b.date ? a.journal_id.localeCompare(b.journal_id) : a.date.localeCompare(b.date)));
  for (const l of inRange) {
    bal += sign * (l.debit_sen - l.credit_sen);
    rowsOut.push({ journal: jmap.get(l.journal_id)!, line: l, balance: bal });
  }
  return { opening, closing: bal, rows: rowsOut };
}

/** Balance per money account (and all accounts) at a date. */
export function balances(books: Pick<Books, "journals" | "lines">, asAt: string): Map<string, number> {
  return netByAccount(datedLines(books), null, asAt);
}

// ---------- Who owes me / Who I owe ----------

export interface OpenItem {
  doc: Document;
  paid: number;
  outstanding: number;
  daysOverdue: number;
  bucket: "notDue" | "d30" | "d60" | "d90" | "over90";
}

export function allocatedByDoc(allocations: Allocation[], journals: Journal[]): Map<string, number> {
  const voided = voidedIds(journals);
  const m = new Map<string, number>();
  for (const a of allocations) {
    if (voided.has(a.payment_journal_id)) continue;
    m.set(a.document_id, (m.get(a.document_id) || 0) + a.amount_sen);
  }
  return m;
}

export function openItems(books: Books, kind: "INV" | "BILL", asAt: string): OpenItem[] {
  const voided = voidedIds(books.journals);
  const paid = allocatedByDoc(books.allocations, books.journals);
  const out: OpenItem[] = [];
  for (const d of books.documents) {
    if (d.doc_type !== kind) continue;
    if (d.journal_id && voided.has(d.journal_id)) continue;
    const p = paid.get(d.document_id) || 0;
    const outstanding = d.total_sen - p;
    if (outstanding <= 0) continue;
    const days = d.due_date ? daysBetween(d.due_date, asAt) : 0;
    const bucket = days <= 0 ? "notDue" : days <= 30 ? "d30" : days <= 60 ? "d60" : days <= 90 ? "d90" : "over90";
    out.push({ doc: d, paid: p, outstanding, daysOverdue: Math.max(0, days), bucket });
  }
  return out.sort((a, b) => a.doc.doc_date.localeCompare(b.doc.doc_date));
}

/** Allocate a payment to the oldest unpaid documents of a contact (DQ1). */
export function allocateOldestFirst(items: OpenItem[], contactId: string, amount: number): { document_id: string; amount: number }[] {
  const out: { document_id: string; amount: number }[] = [];
  let left = amount;
  for (const it of items) {
    if (left <= 0) break;
    if (it.doc.contact_id !== contactId) continue;
    const take = Math.min(left, it.outstanding);
    out.push({ document_id: it.doc.document_id, amount: take });
    left -= take;
  }
  return out;
}

// ---------- Home dashboard helpers ----------

/** Cash + bank total at the end of each day in the month. */
export function dailyMoney(books: Pick<Books, "journals" | "lines">, from: string, to: string): { date: string; sen: number }[] {
  const lines = datedLines(books).filter((l) => isMoneyCode(l.account_code));
  let bal = 0;
  const byDay = new Map<string, number>();
  for (const l of lines) {
    if (l.date < from) bal += l.debit_sen - l.credit_sen;
    else if (l.date <= to) byDay.set(l.date, (byDay.get(l.date) || 0) + l.debit_sen - l.credit_sen);
  }
  const out: { date: string; sen: number }[] = [];
  const d = new Date(from + "T00:00:00Z");
  const end = new Date(to + "T00:00:00Z");
  while (d <= end) {
    const k = d.toISOString().slice(0, 10);
    bal += byDay.get(k) || 0;
    out.push({ date: k, sen: bal });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function costBreakdown(pl: ProfitLoss): Row[] {
  return [...pl.cost, ...pl.expense].filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount);
}

export function previousMonth(date: string): Period {
  const from = shiftMonth(date, -1);
  const [y, m] = from.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from, to: `${from.slice(0, 7)}-${String(last).padStart(2, "0")}` };
}

export function accountName(accounts: Account[], code: string, lang: string): string {
  const a = accounts.find((x) => x.code === code);
  if (!a) return code;
  return (lang === "ms" ? a.name_ms : lang === "zh" ? a.name_zh : a.name_en) || a.name_en;
}
