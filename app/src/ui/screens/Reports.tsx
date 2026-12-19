import { useMemo, useState } from "react";
import { useApp } from "../../state/app";
import { Amount, Bars, Chips, Screen, Seg, Sheet } from "../components";
import { accLabel, contactName, docTypeLabel, entryLabel } from "../helpers";
import { balanceSheet, cashFlow, costBreakdown, fyStart, ledger, openItems, profitLoss, trialBalance, type CfLine, type Period, type Row } from "../../domain/reports";
import { classOf, normalSign } from "../../domain/coa";
import type { Books } from "../../domain/types";
import { fmtDate, fmtRM, monthEnd, monthStart, shiftMonth, todayMY } from "../../lib/util";
import { renderPdf, shareFile, toCsv, type PdfRow } from "../../platform/pdf";
import type { T } from "../../lib/i18n";

type PeriodKey = "thisMonth" | "lastMonth" | "thisYear" | "lastYear";
type Report = "pl" | "bs" | "cf" | "tb";

function periodOf(k: PeriodKey, today: string, fyMonth: number): Period {
  if (k === "thisMonth") return { from: monthStart(today), to: today };
  if (k === "lastMonth") {
    const d = shiftMonth(monthStart(today), -1);
    return { from: d, to: monthEnd(d) };
  }
  const fy = fyStart(today, fyMonth);
  if (k === "thisYear") return { from: fy, to: today };
  const from = shiftMonth(fy, -12);
  return { from, to: monthEnd(shiftMonth(fy, -1)) };
}

export function Reports() {
  const { t, lang, books, prefs, go } = useApp();
  const [pk, setPk] = useState<PeriodKey>("thisMonth");
  const [rep, setRep] = useState<Report>("pl");
  const [pro, setPro] = useState(prefs.advanced);
  const [explain, setExplain] = useState<string | null>(null);
  const today = todayMY();
  const p = books ? periodOf(pk, today, books.company.fy_start_month) : { from: today, to: today };
  const data = useMemo(() => {
    if (!books) return null;
    const pl = profitLoss(books, p, books.company.template);
    const bs = balanceSheet(books, p.to, books.company.fy_start_month);
    const cf = cashFlow(books, p);
    const tb = trialBalance(books, p.to);
    return { pl, bs, cf, tb };
  }, [books, p.from, p.to]);
  if (!books || !data) return null;
  const { pl, bs, cf } = data;
  const name = (code: string) => accLabel(books, code, lang);
  const periodText = `${fmtDate(p.from, lang)} – ${fmtDate(p.to, lang)}`;
  const owedToMe = openItems(books, "INV", today).reduce((a, i) => a + i.outstanding, 0);
  const iOwe = openItems(books, "BILL", today).reduce((a, i) => a + i.outstanding, 0);

  const exportPdf = async () => {
    const rows = reportRows(books, t, name, rep, data, pro);
    const blob = await renderPdf([{ kind: "text", text: books.company.name, bold: true, size: 30 }, { kind: "title", text: reportTitle(rep, t) }, { kind: "text", text: rep === "bs" || rep === "tb" ? `${t("asAt")} ${fmtDate(p.to, lang)}` : periodText, muted: true }, { kind: "space", h: 20 }, ...rows], `${books.company.name} · ${reportTitle(rep, t)}`);
    await shareFile(blob, `${reportTitle(rep, t)} ${p.to}.pdf`);
  };
  const exportCsv = async () => {
    const out: (string | number)[][] = [[books.company.name], [reportTitle(rep, t), periodText], []];
    for (const r of reportRows(books, t, name, rep, data, true)) {
      if (r.kind === "pair") out.push([r.left.trim(), r.right.replace(/RM\s?/, "").replace(/,/g, "").replace(/^\((.*)\)$/, "-$1")]);
      if (r.kind === "text") out.push([r.text]);
      if (r.kind === "table") out.push(r.cols.map((c) => c.text.replace(/,/g, "")));
    }
    await shareFile(toCsv(out), `${reportTitle(rep, t)} ${p.to}.csv`);
  };

  return (
    <div className="page">
      <div className="top">
        <h1>{t("reportsTitle")}</h1>
        <Seg<"s" | "p"> value={pro ? "p" : "s"} onChange={(v) => setPro(v === "p")} options={[{ v: "s", label: t("simple") }, { v: "p", label: t("professional") }]} />
      </div>
      <Chips<PeriodKey> value={pk} onChange={setPk} options={[{ v: "thisMonth", label: t("thisMonth") }, { v: "lastMonth", label: t("lastMonth") }, { v: "thisYear", label: t("thisYear") }, { v: "lastYear", label: t("lastYear") }]} />
      <div className="muted small" style={{ margin: "6px 0 12px" }}>{periodText}</div>

      {!pro ? (
        <>
          <div className="card">
            <div className="spread"><h3>{t("didIMakeMoney")}</h3><button className="link" onClick={() => setExplain("pl")}>{t("whatDoesThisMean")}</button></div>
            <div className={`big ${pl.netProfit < 0 ? "neg" : "pos"}`}>{pl.netProfit < 0 ? t("lossOf", { amount: fmtRM(-pl.netProfit) }) : t("profitOf", { amount: fmtRM(pl.netProfit) })}</div>
            <div className="tot"><span>{t("sales")}</span><span>{fmtRM(pl.totalRevenue)}</span></div>
            <div className="tot"><span>{t("costOfSales")}</span><span>−{fmtRM(pl.totalCost)}</span></div>
            <div className="tot"><span>{t("expenses")}</span><span>−{fmtRM(pl.totalExpense)}</span></div>
            {pl.foodCostBp !== null && books.company.template === "fnb" && <div className="muted small" style={{ marginTop: 6 }}>{t("foodCostPct", { pct: (pl.foodCostBp / 100).toFixed(1) })}</div>}
          </div>
          {pl.totalCost + pl.totalExpense > 0 && (
            <div className="card">
              <h3>{t("whereMoneyWent")}</h3>
              <Bars rows={[...costBreakdown(pl)].sort((a, b) => b.amount - a.amount).slice(0, 6).map((r) => ({ label: name(r.code), sen: r.amount }))} total={pl.totalCost + pl.totalExpense} />
            </div>
          )}
          <div className="card">
            <div className="spread"><h3>{t("whatIHave")}</h3><button className="link" onClick={() => setExplain("bs")}>{t("whatDoesThisMean")}</button></div>
            <div className="tot"><span>{t("moneyInBankCash")}</span><span>{fmtRM(bs.money.reduce((a, r) => a + r.amount, 0))}</span></div>
            <button className="tot link-row" onClick={() => go("aging", { kind: "INV" })}><span>{t("customersOweMe")}</span><span>{fmtRM(owedToMe)} ›</span></button>
            <button className="tot link-row" onClick={() => go("aging", { kind: "BILL" })}><span>{t("iOweSuppliers")}</span><span>{fmtRM(iOwe)} ›</span></button>
            <div className="tot grand"><span>{t("worth")}</span><span>{fmtRM(bs.totalEquity)}</span></div>
          </div>
          <div className="card">
            <div className="spread"><h3>{t("cashMovement")}</h3><button className="link" onClick={() => setExplain("cf")}>{t("whatDoesThisMean")}</button></div>
            <div className="tot"><span>{t("cashStart")}</span><span>{fmtRM(cf.opening)}</span></div>
            <div className="tot"><span>{t("cashFromBusiness")}</span><Amount sen={cf.operating} /></div>
            <div className="tot"><span>{t("cashEquipment")}</span><Amount sen={cf.investing} /></div>
            <div className="tot"><span>{t("cashOwnerLoans")}</span><Amount sen={cf.financing} /></div>
            <div className="tot grand"><span>{t("cashEnd")}</span><span>{fmtRM(cf.closing)}</span></div>
          </div>
          <button className="btn secondary" onClick={() => setPro(true)}>{t("seeFullReports")}</button>
        </>
      ) : (
        <>
          <Seg<Report> value={rep} onChange={setRep} options={[{ v: "pl", label: t("repPL") }, { v: "bs", label: t("repBS") }, { v: "cf", label: t("repCF") }, { v: "tb", label: t("repTB") }]} />
          <div className="card report">
            <h3>{reportTitle(rep, t)}</h3>
            <div className="muted small">{rep === "bs" || rep === "tb" ? `${t("asAt")} ${fmtDate(p.to, lang)}` : periodText}</div>
            <ReportTable rows={reportRows(books, t, name, rep, data, true)} onCode={(code) => go("ledger", { code, from: p.from, to: p.to })} />
            {rep === "bs" && !bs.balanced && <div className="danger small">{t("notBalanced")}</div>}
          </div>
          <div className="btnrow">
            <button className="btn secondary" onClick={exportPdf}>{t("exportPdf")}</button>
            <button className="btn secondary" onClick={exportCsv}>{t("exportExcel")}</button>
          </div>
          <div className="btnrow" style={{ marginTop: 8 }}>
            <button className="btn ghost" onClick={() => go("aging", { kind: "INV" })}>{t("customersOweMe")}</button>
            <button className="btn ghost" onClick={() => go("aging", { kind: "BILL" })}>{t("iOweSuppliers")}</button>
          </div>
        </>
      )}
      {explain && (
        <Sheet title={t("whatDoesThisMean")} onClose={() => setExplain(null)}>
          <p>{explain === "pl" ? t("explainPL") : explain === "bs" ? t("explainBS") : t("explainCF")}</p>
          <button className="btn" onClick={() => setExplain(null)}>{t("ok")}</button>
        </Sheet>
      )}
    </div>
  );
}

function reportTitle(r: Report, t: T): string {
  return r === "pl" ? t("repPLFull") : r === "bs" ? t("repBSFull") : r === "cf" ? t("repCFFull") : t("repTBFull");
}

type Data = { pl: ReturnType<typeof profitLoss>; bs: ReturnType<typeof balanceSheet>; cf: ReturnType<typeof cashFlow>; tb: ReturnType<typeof trialBalance> };
type RRow = PdfRow & { code?: string };

const money = (sen: number) => (sen < 0 ? `(${fmtRM(-sen)})` : fmtRM(sen));

function reportRows(books: Books, t: T, name: (c: string) => string, rep: Report, d: Data, detail: boolean): RRow[] {
  const out: RRow[] = [];
  const section = (title: string, rows: Row[], total: number, totalLabel: string) => {
    out.push({ kind: "text", text: title, bold: true });
    if (detail) for (const r of rows) out.push({ kind: "pair", left: `${r.code}  ${name(r.code)}`, right: money(r.amount), indent: 24, code: r.code });
    out.push({ kind: "pair", left: totalLabel, right: money(total), bold: true });
    out.push({ kind: "space", h: 10 });
  };
  if (rep === "pl") {
    const pl = d.pl;
    section(t("sales"), pl.revenue, pl.totalRevenue, t("totalSales"));
    section(t("costOfSales"), pl.cost, pl.totalCost, t("totalCostOfSales"));
    out.push({ kind: "pair", left: t("grossProfit"), right: money(pl.grossProfit), bold: true }, { kind: "space", h: 10 });
    section(t("expenses"), pl.expense, pl.totalExpense, t("totalExpenses"));
    out.push({ kind: "rule", strong: true }, { kind: "pair", left: pl.netProfit < 0 ? t("netLoss") : t("netProfit"), right: money(pl.netProfit), bold: true, size: 28 });
  } else if (rep === "bs") {
    const bs = d.bs;
    section(t("moneyInBankCash"), bs.money, bs.money.reduce((a, r) => a + r.amount, 0), t("totalMoney"));
    section(t("otherAssets"), bs.otherAssets, bs.otherAssets.reduce((a, r) => a + r.amount, 0), t("totalOtherAssets"));
    out.push({ kind: "pair", left: t("totalAssets"), right: money(bs.totalAssets), bold: true }, { kind: "space", h: 14 });
    section(t("liabilities"), bs.liabilities, bs.totalLiabilities, t("totalLiabilities"));
    out.push({ kind: "text", text: t("ownerEquity"), bold: true });
    for (const r of bs.equity) out.push({ kind: "pair", left: `${r.code}  ${name(r.code)}`, right: money(r.amount), indent: 24, code: r.code });
    out.push({ kind: "pair", left: t("retainedProfit"), right: money(bs.accumulatedProfit), indent: 24 });
    out.push({ kind: "pair", left: t("profitThisYear"), right: money(bs.profitThisYear), indent: 24 });
    out.push({ kind: "pair", left: t("totalEquity"), right: money(bs.totalEquity), bold: true });
    out.push({ kind: "rule", strong: true }, { kind: "pair", left: t("totalLiabEquity"), right: money(bs.totalLiabilities + bs.totalEquity), bold: true });
  } else if (rep === "cf") {
    const cf = d.cf;
    const part = (k: CfLine, label: string) => cf.parts[k] && out.push({ kind: "pair", left: label, right: money(cf.parts[k]), indent: 24 });
    out.push({ kind: "text", text: t("cfOperating"), bold: true });
    part("customers", t("cfCustomers"));
    part("purchases", t("cfPurchases"));
    part("sst", t("cfSst"));
    part("otherOp", t("cfOther"));
    out.push({ kind: "pair", left: t("cfNetOperating"), right: money(cf.operating), bold: true }, { kind: "space", h: 10 });
    out.push({ kind: "text", text: t("cfInvesting"), bold: true });
    part("equipmentBought", t("cfEquipBought"));
    part("equipmentSold", t("cfEquipSold"));
    out.push({ kind: "pair", left: t("cfNetInvesting"), right: money(cf.investing), bold: true }, { kind: "space", h: 10 });
    out.push({ kind: "text", text: t("cfFinancing"), bold: true });
    part("ownerIn", t("cfOwnerIn"));
    part("ownerOut", t("cfOwnerOut"));
    part("loansIn", t("cfLoansIn"));
    part("loansOut", t("cfLoansOut"));
    out.push({ kind: "pair", left: t("cfNetFinancing"), right: money(cf.financing), bold: true }, { kind: "space", h: 10 });
    out.push({ kind: "pair", left: t("cashStart"), right: money(cf.opening) }, { kind: "pair", left: t("cfNetChange"), right: money(cf.netChange) });
    out.push({ kind: "rule", strong: true }, { kind: "pair", left: t("cashEnd"), right: money(cf.closing), bold: true });
  } else {
    out.push({ kind: "table", header: true, cols: [{ text: t("account"), width: 6 }, { text: t("debit"), width: 2, align: "right" }, { text: t("credit"), width: 2, align: "right" }] });
    for (const r of d.tb.rows) out.push({ kind: "table", cols: [{ text: `${r.code} ${name(r.code)}`, width: 6 }, { text: r.debit ? fmtRM(r.debit).replace("RM ", "") : "", width: 2, align: "right" }, { text: r.credit ? fmtRM(r.credit).replace("RM ", "") : "", width: 2, align: "right" }], code: r.code });
    out.push({ kind: "rule", strong: true }, { kind: "table", bold: true, cols: [{ text: t("total"), width: 6 }, { text: fmtRM(d.tb.debit).replace("RM ", ""), width: 2, align: "right" }, { text: fmtRM(d.tb.credit).replace("RM ", ""), width: 2, align: "right" }] });
  }
  void books;
  return out;
}

function ReportTable({ rows, onCode }: { rows: RRow[]; onCode: (code: string) => void }) {
  return (
    <div className="rtable">
      {rows.map((r, i) => {
        if (r.kind === "space") return <div key={i} style={{ height: 8 }} />;
        if (r.kind === "rule") return <hr key={i} className={r.strong ? "strong" : ""} />;
        if (r.kind === "text" || r.kind === "title") return <div key={i} className="rhead">{r.text}</div>;
        if (r.kind === "pair")
          return (
            <button key={i} className={`rrow ${r.bold ? "b" : ""}`} style={{ paddingLeft: r.indent ? 14 : 0 }} disabled={!r.code} onClick={() => r.code && onCode(r.code)}>
              <span>{r.left}</span><span>{r.right}</span>
            </button>
          );
        return (
          <button key={i} className={`rrow tb ${r.header || r.bold ? "b" : ""}`} disabled={!r.code} onClick={() => r.code && onCode(r.code)}>
            {r.cols.map((c, j) => <span key={j} style={{ flex: c.width, textAlign: c.align || "left" }}>{c.text}</span>)}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Ledger (one account, all its entries) ----------

export function Ledger({ code, from, to }: { code: string; from?: string; to?: string }) {
  const { t, lang, books, go } = useApp();
  const today = todayMY();
  const [p] = useState<Period>({ from: from || fyStart(today, books?.company.fy_start_month || 1), to: to || today });
  if (!books) return null;
  const sign = normalSign(code);
  const l = ledger(books, code, p, sign);
  const isPL = ["revenue", "cost", "expense"].includes(classOf(code));
  return (
    <Screen title={accLabel(books, code, lang)} sub={`${fmtDate(p.from, lang)} – ${fmtDate(p.to, lang)}`}>
      {!isPL && <div className="tot"><span>{t("openingBalance")}</span><span>{money(l.opening)}</span></div>}
      {l.rows.length === 0 ? (
        <div className="empty">{t("noEntries")}</div>
      ) : (
        <div className="list">
          {l.rows.map((r) => (
            <button key={r.line.line_id} className="row" onClick={() => go("entry", { id: r.journal.journal_id })}>
              <div className="grow">
                <div className="title">{r.journal.description || entryLabel(r.journal.entry_type, t, books.company.structure === "sdn")}</div>
                <div className="meta">{fmtDate(r.journal.date, lang)}{r.journal.contact_id ? ` · ${contactName(books, r.journal.contact_id, t)}` : ""}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="amt">{r.line.debit_sen ? `Dr ${fmtRM(r.line.debit_sen)}` : `Cr ${fmtRM(r.line.credit_sen)}`}</div>
                <div className="meta">{money(r.balance)}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      <div className="tot grand"><span>{isPL ? t("total") : t("closingBalance")}</span><span>{money(isPL ? l.closing - l.opening : l.closing)}</span></div>
    </Screen>
  );
}

// ---------- Who owes me / Who I owe ----------

export function Aging({ kind }: { kind: "INV" | "BILL" }) {
  const { t, lang, books, go } = useApp();
  if (!books) return null;
  const items = openItems(books, kind, todayMY());
  const total = items.reduce((a, i) => a + i.outstanding, 0);
  const buckets = (["notDue", "d30", "d60", "d90", "over90"] as const).map((b) => ({ b, sen: items.filter((i) => i.bucket === b).reduce((a, i) => a + i.outstanding, 0) }));
  const byContact = new Map<string, number>();
  for (const i of items) byContact.set(i.doc.contact_id, (byContact.get(i.doc.contact_id) || 0) + i.outstanding);
  return (
    <Screen title={kind === "INV" ? t("customersOweMe") : t("iOweSuppliers")} sub={fmtRM(total)}>
      <div className="card">
        {buckets.map((x) => (
          <div className="tot" key={x.b}><span>{t(`bucket_${x.b}`)}</span><span className={x.b !== "notDue" && x.sen ? "neg" : ""}>{fmtRM(x.sen)}</span></div>
        ))}
      </div>
      {[...byContact].sort((a, b) => b[1] - a[1]).map(([cid, sen]) => (
        <div key={cid || "none"}>
          <div className="section spread"><span>{contactName(books, cid, t)}</span><span>{fmtRM(sen)}</span></div>
          <div className="list">
            {items.filter((i) => i.doc.contact_id === cid).map((i) => (
              <button key={i.doc.document_id} className="row" onClick={() => go("doc", { id: i.doc.document_id })}>
                <div className="grow">
                  <div className="title">{i.doc.doc_number || i.doc.supplier_ref || docTypeLabel(i.doc.doc_type, t)}</div>
                  <div className="meta">{fmtDate(i.doc.doc_date, lang)}{i.daysOverdue > 0 ? ` · ${t("daysOverdue", { n: i.daysOverdue })}` : ""}</div>
                </div>
                <div className="amt">{fmtRM(i.outstanding)}</div>
              </button>
            ))}
          </div>
        </div>
      ))}
      {items.length === 0 && <div className="empty">{t("nothingOutstanding")}</div>}
    </Screen>
  );
}
