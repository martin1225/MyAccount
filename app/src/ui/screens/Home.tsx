import { useMemo } from "react";
import { useApp } from "../../state/app";
import { Badge, Bars, LineChart } from "../components";
import { IChev, IRefresh } from "../icons";
import { balances, costBreakdown, dailyMoney, openItems, profitLoss, trialBalance } from "../../domain/reports";
import { fmtDate, fmtMonth, fmtRM, monthEnd, monthStart, todayMY } from "../../lib/util";
import { accLabel, badgeFor, entryLabel, isPending, journalAmount, linesByJournal, moneyAccounts } from "../helpers";
import { voidedIds } from "../../domain/journal";
import type { Books } from "../../domain/types";
import type { T } from "../../lib/i18n";

export function attentionItems(books: Books, t: T, lang: string, today: string): { text: string; go?: [string, Record<string, unknown>?] }[] {
  const out: { text: string; go?: [string, Record<string, unknown>?] }[] = [];
  const bal = balances(books, today);
  for (const a of moneyAccounts(books)) {
    if ((bal.get(a.code) || 0) < 0) out.push({ text: t("attnNegative", { account: accLabel(books, a.code, lang as never) }), go: ["ledger", { code: a.code }] });
  }
  const unc = books.lines.filter((l) => l.account_code === "6999" && l.debit_sen > 0).length;
  if (unc) out.push({ text: t("attnUncategorised", { n: unc }), go: ["ledger", { code: "6999" }] });
  if ((bal.get("3950") || 0) !== 0) out.push({ text: t("attnOpening") });
  const overdue = openItems(books, "INV", today).filter((i) => i.daysOverdue > 0);
  if (overdue.length) out.push({ text: t("attnOverdue", { n: overdue.length, amount: fmtRM(overdue.reduce((a, i) => a + i.outstanding, 0)) }), go: ["aging"] });
  const pl = profitLoss(books, { from: monthStart(today), to: today });
  const misc = pl.expense.find((r) => r.code === "6990")?.amount || 0;
  if (pl.totalExpense > 0 && misc > pl.totalExpense * 0.05 && misc > 5000) out.push({ text: t("attnMisc"), go: ["ledger", { code: "6990" }] });
  const tb = trialBalance(books, "9999-12-31");
  if (tb.debit !== tb.credit) out.push({ text: t("attnUnbalanced") });
  const pending = books.journals.filter(isPending).length;
  if (pending) out.push({ text: t("staffEntriesPending", { n: pending }), go: ["money", { filter: "check" }] });
  return out;
}

export function Home() {
  const app = useApp();
  const { t, lang, books, go, profile, isDemo, refresh, syncing, lastLock, prefs, setPrefs, role, logout, needsPick } = app;
  const today = todayMY();
  const data = useMemo(() => {
    if (!books) return null;
    const from = monthStart(today);
    const to = monthEnd(today);
    const bal = balances(books, today);
    const money = moneyAccounts(books).map((a) => ({ a, sen: bal.get(a.code) || 0 })).filter((x) => x.sen !== 0 || x.a.code === "1000");
    const pl = profitLoss(books, { from, to }, books.company.template);
    const owes = bal.get("1100") || 0;
    const iOwe = -(bal.get("2000") || 0);
    const points = dailyMoney(books, from, today);
    const costs = costBreakdown(pl);
    const totalCosts = costs.reduce((a, r) => a + r.amount, 0);
    return { money, total: money.reduce((a, x) => a + x.sen, 0), pl, owes, iOwe, points, costs, totalCosts };
  }, [books, today]);
  if (!books || !data) return null;
  const voided = voidedIds(books.journals);
  const byJ = linesByJournal(books);
  const recent = [...books.journals].filter((j) => !j.reverses_journal_id && !voided.has(j.journal_id)).sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at)).slice(0, 5);
  const attention = attentionItems(books, t, lang, today);
  const sen = data.pl.totalRevenue > 0 ? Math.round((data.pl.netProfit / data.pl.totalRevenue) * 100) : 0;
  const sdn = books.company.structure === "sdn";
  const showChecklist = !prefs.checklistDismissed && role === "owner";
  const topCosts = data.costs.slice(0, 5);
  const otherCosts = data.costs.slice(5).reduce((a, r) => a + r.amount, 0);

  return (
    <div className="page">
      <div className="top">
        <div style={{ flex: 1 }}>
          <div className="sub">{books.company.name}</div>
          <h1>{t("hello", { name: (profile?.name || "").split(" ")[0] || books.company.name })}</h1>
        </div>
        {!isDemo && (
          <button className="iconbtn" onClick={() => refresh(true)} aria-label="Refresh">
            <span className={syncing ? "sync on" : ""}>{!syncing && <IRefresh />}</span>
          </button>
        )}
      </div>

      {isDemo && (
        <div className="banner info">
          <span style={{ flex: 1 }}>{t("demoBanner")}</span>
          <button className="btn small" onClick={() => logout()}>{t("startReal")}</button>
        </div>
      )}
      {lastLock && (lastLock.locked > 0 || lastLock.rejected > 0) && (
        <div className={lastLock.rejected ? "banner attn" : "banner soft"}>
          {lastLock.locked > 0 && <span>{t("staffEntriesLocked", { n: lastLock.locked })}. </span>}
          {lastLock.rejected > 0 && <span>{t("staffEntriesRejected", { n: lastLock.rejected })}</span>}
        </div>
      )}
      {needsPick.length > 0 && <NeedsPick />}

      <div className="card">
        <div className="muted small">{t("moneyNow")}</div>
        <div className="big">{fmtRM(data.total)}</div>
        <div style={{ marginTop: 6 }}>
          {data.money.map((m) => (
            <button key={m.a.code} className="row" style={{ padding: "6px 0", minHeight: 40, borderBottom: 0 }} onClick={() => go("ledger", { code: m.a.code })}>
              <span className="grow muted">{accLabel(books, m.a.code, lang)}</span>
              <span className={m.sen < 0 ? "amt neg" : "amt"}>{fmtRM(m.sen)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="spread">
          <div className="muted small">{data.pl.netProfit >= 0 ? t("profitThisMonth") : t("lossThisMonth")}</div>
          <button className="link" style={{ padding: 0, minHeight: 0 }} onClick={() => app.setTab("reports")}>{t("details")}</button>
        </div>
        <div className={data.pl.netProfit >= 0 ? "big pos" : "big neg"}>{fmtRM(data.pl.netProfit)}</div>
        {data.pl.totalRevenue > 0 ? (
          <>
            <div className="meter" role="img" aria-label={t("keepSen", { sen })}>
              <i style={{ width: `${Math.max(0, Math.min(100, sen))}%` }} />
            </div>
            <div className="small">{t("keepSen", { sen: Math.max(0, sen) })}</div>
          </>
        ) : (
          <div className="muted small">{t("noSalesYet")}</div>
        )}
      </div>

      <div className="grid2" style={{ marginBottom: 12 }}>
        <button className="card" style={{ textAlign: "left", border: 0 }} onClick={() => go("aging", { kind: "INV" })}>
          <div className="muted small">{t("customersOwe")}</div>
          <div className="mid">{fmtRM(data.owes)}</div>
        </button>
        <button className="card" style={{ textAlign: "left", border: 0 }} onClick={() => go("aging", { kind: "BILL" })}>
          <div className="muted small">{t("youOwe")}</div>
          <div className="mid">{fmtRM(data.iOwe)}</div>
        </button>
      </div>

      <div className="card">
        <h3>{t("cashThroughMonth", { month: fmtMonth(today, lang) })}</h3>
        <div className="cap">{t("chartCaption")}</div>
        <LineChart points={data.points} lang={lang} />
      </div>

      <div className="card">
        <h3>{t("needsAttention")}</h3>
        {attention.length === 0 ? (
          <div className="soft">✓ {t("allGood")}</div>
        ) : (
          attention.map((a, i) => (
            <button key={i} className="row attn" style={{ borderRadius: 12, marginBottom: 6, border: 0 }} onClick={() => a.go && (a.go[0] === "money" ? app.setTab("money") : go(a.go[0], a.go[1]))}>
              <span className="grow">{a.text}</span>
              {a.go && <IChev size={18} />}
            </button>
          ))
        )}
      </div>

      <div className="card">
        <h3>{t("whereMoneyWent")}</h3>
        <div className="cap">{t("whereCaption")}</div>
        {topCosts.length ? (
          <Bars rows={[...topCosts.map((r) => ({ label: accLabel(books, r.code, lang), sen: r.amount })), ...(otherCosts ? [{ label: t("more"), sen: otherCosts }] : [])]} total={data.totalCosts} />
        ) : (
          <div className="muted small">{t("noCostsYet")}</div>
        )}
      </div>

      {showChecklist && (
        <div className="card">
          <div className="spread"><h3>{t("checklistTitle")}</h3><button className="link" onClick={() => setPrefs({ checklistDismissed: true })}>{t("close")}</button></div>
          {[
            { k: "checklistLogo", go: "business" },
            { k: "checklistPin", go: "pin" },
            { k: "checklistStaff", go: "staff" },
            { k: "checklistScan", go: "scanning" },
          ].map((c) => (
            <button key={c.k} className="row" onClick={() => go(c.go)}>
              <span className="grow">{t(c.k as never)}</span>
              <IChev size={18} />
            </button>
          ))}
        </div>
      )}

      <div className="section">{t("recentEntries")}</div>
      {recent.length === 0 ? (
        <div className="card center">
          <h3>{t("firstSale")}</h3>
          <p className="muted">{t("firstSaleBody")}</p>
        </div>
      ) : (
        <div className="list">
          {recent.map((j) => {
            const amt = journalAmount(byJ.get(j.journal_id) || []);
            const b = badgeFor(j.entry_type, t);
            return (
              <button key={j.journal_id} className="row" onClick={() => go("entry", { id: j.journal_id })}>
                <div className="grow">
                  <div className="title">{j.description || entryLabel(j.entry_type, t, sdn)}</div>
                  <div className="meta">
                    {fmtDate(j.date, lang)} · <Badge cls={b.cls}>{b.text}</Badge> {isPending(j) && <Badge cls="b-info">{t("notLocked")}</Badge>}
                  </div>
                </div>
                <div className={amt.money ? (amt.sen > 0 ? "amt pos" : "amt") : "amt muted"}>{amt.money && amt.sen > 0 ? "+" : ""}{fmtRM(amt.sen)}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NeedsPick() {
  const { t, needsPick, refresh, showToast } = useApp();
  return (
    <div className="banner info">
      <span style={{ flex: 1 }}>{t("needsPick")}</span>
      <button
        className="btn small"
        onClick={async () => {
          try {
            const { pickFiles } = await import("../../platform/google");
            await pickFiles(needsPick, "MyAccount");
            await refresh(true);
          } catch {
            showToast(t("tryAgain"));
          }
        }}
      >
        {t("needsPickButton")}
      </button>
    </div>
  );
}

/** S12 — staff home: daily jobs, no money totals (PRD Q6). */
export function StaffHome() {
  const { t, lang, books, go, profile, store } = useApp();
  if (!books) return null;
  const today = todayMY();
  const mine = [...books.journals].filter((j) => !j.reverses_journal_id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const todays = mine.filter((j) => j.date === today || j.created_at.slice(0, 10) === today);
  const byJ = linesByJournal(books);
  const sdn = books.company.structure === "sdn";
  void store;
  return (
    <div className="page">
      <div className="top">
        <div style={{ flex: 1 }}>
          <div className="sub">{t("staffWorkFor", { company: books.company.name })}</div>
          <h1>{t("staffHello", { name: (profile?.name || "").split(" ")[0] })}</h1>
        </div>
      </div>
      <button className="choice big" onClick={() => go("scan")}>
        <span className="ico">📷</span>
        <span><div className="t">{t("addScan")}</div><div className="h">{t("addScanHint")}</div></span>
      </button>
      <button className="choice" onClick={() => go("newdoc", { type: "CS" })}>
        <span className="ico">🧾</span>
        <span><div className="t">{t("addSale")}</div><div className="h">{t("addSaleHint")}</div></span>
      </button>
      <button className="choice" onClick={() => go("form", { type: "E03" })}>
        <span className="ico">💵</span>
        <span><div className="t">{t("addCustomerPaid")}</div></span>
      </button>
      <div className="section">{t("myEntriesToday")}</div>
      {todays.length === 0 ? <div className="card muted center">{t("noEntriesToday")}</div> : <EntryStatusList list={todays} byJ={byJ} sdn={sdn} lang={lang} />}
      {mine.length > todays.length && (
        <>
          <div className="section">{t("myEntries")}</div>
          <EntryStatusList list={mine.filter((j) => !todays.includes(j)).slice(0, 30)} byJ={byJ} sdn={sdn} lang={lang} />
        </>
      )}
    </div>
  );
}

function EntryStatusList({ list, byJ, sdn, lang }: { list: Books["journals"]; byJ: ReturnType<typeof linesByJournal>; sdn: boolean; lang: string }) {
  const { t, go } = useApp();
  return (
    <div className="list">
      {list.map((j) => {
        const st = j.status === "locked" ? { c: "b-income", s: t("statusLocked") } : j.status === "rejected" ? { c: "b-danger", s: t("statusRejected", { reason: j.reject_reason || "" }) } : { c: "b-info", s: t("statusPending") };
        const amt = journalAmount(byJ.get(j.journal_id) || []);
        return (
          <button key={j.journal_id} className="row" onClick={() => go("entry", { id: j.journal_id })}>
            <div className="grow">
              <div className="title">{j.description || entryLabel(j.entry_type, t, sdn)}</div>
              <div className="meta">{fmtDate(j.date, lang)} · <Badge cls={st.c}>{st.s}</Badge></div>
            </div>
            <div className="amt">{fmtRM(Math.abs(amt.sen))}</div>
          </button>
        );
      })}
    </div>
  );
}
